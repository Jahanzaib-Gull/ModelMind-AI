"""Local accounts use opaque session tokens and salted scrypt password hashes."""
import base64
import hashlib
import json
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import hmac
import os
import secrets

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from psycopg.errors import UniqueViolation

from app.core.database import connect

router = APIRouter(prefix='/api/account')
COOKIE = 'modelmind_session'


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=64, pattern=r'^[A-Za-z0-9_.-]+$')
    password: str = Field(min_length=10, max_length=128)


def derived(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def identity(modelmind_session: str | None = Cookie(None)):
    if not modelmind_session:
        return None
    with connect() as db:
        row = db.execute('SELECT username FROM sessions WHERE token=%s AND expires>now()',
                         (digest(modelmind_session),)).fetchone()
    if not row:
        return None
    return row[0]


def require_user(username=Depends(identity)):
    if username is None:
        raise HTTPException(401, 'Sign in to use ModelMind Studio.')
    return username


def require_studio_user(username=Depends(require_user)):
    with connect() as db:
        if is_admin(db, username):
            raise HTTPException(403, 'Use the administrator dashboard with this account.')
    return username


def issue(db, username, response):
    token = secrets.token_urlsafe(32)
    db.execute("INSERT INTO sessions VALUES (%s,%s,now()+interval '1 day')", (digest(token), username))
    response.set_cookie(COOKIE, token, max_age=86400, httponly=True, samesite='strict',
                        secure=os.getenv('COOKIE_SECURE') == 'true', path='/api')
    return {'username': username}


@router.post('/register')
def register(data: Credentials, response: Response):
    username = data.username.lower()
    salt = secrets.token_bytes(16)
    try:
        with connect() as db:
            db.execute('INSERT INTO users (username,salt,hash) VALUES (%s,%s,%s)', (username, salt, derived(data.password, salt)))
            return issue(db, username, response)
    except UniqueViolation as exc:
        raise HTTPException(409, 'Username already exists.') from exc


@router.post('/login')
def login(data: Credentials, response: Response):
    with connect() as db:
        username = data.username.lower()
        row = db.execute('SELECT salt, hash FROM users WHERE username=%s', (username,)).fetchone()
        actual = derived(data.password, bytes(row[0]) if row else bytes(16))
        if not row or not hmac.compare_digest(actual, bytes(row[1])):
            raise HTTPException(401, 'Invalid credentials.')
        return issue(db, username, response)


@router.post('/logout')
def logout(response: Response, modelmind_session: str | None = Cookie(None)):
    if modelmind_session:
        with connect() as db:
            db.execute('DELETE FROM sessions WHERE token=%s', (digest(modelmind_session),))
    response.delete_cookie(COOKIE, path='/api')
    return {'username': None}


@router.get('/me')
def me(modelmind_session: str | None = Cookie(None)):
    username = identity(modelmind_session)
    display_name = username
    if username and username.startswith("google:"):
        with connect() as db:
            row = db.execute('SELECT display_name FROM users WHERE username=%s', (username,)).fetchone()
        display_name = row[0] if row and row[0] else "Google account"
        # Use the internal identity for authorization, including Google accounts.
    admin = False
    if username:
        with connect() as db:
            admin = is_admin(db, username)
    return {'username': display_name, 'google_enabled': bool(google_settings()), 'is_admin': admin}


def is_admin(db, username):
    return db.execute("SELECT EXISTS(SELECT FROM user_roles WHERE username=%s AND role_name='admin')",
                      (username,)).fetchone()[0]


OAUTH_PATH = '/api/account/google'
FLOW_COOKIE = 'modelmind_google_flow'


def google_settings():
    config = tuple(os.getenv(key, '') for key in (
        'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI',
    ))
    return config if all(config) else None


@router.get('/google')
def google_start(portal: str = "studio"):
    config = google_settings()
    if not config:
        raise HTTPException(503, 'Google sign-in is not configured.')
    client_id, _, redirect_uri = config
    state = ('admin-' if portal == 'admin' else 'studio-') + secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    params = urlencode({
        'client_id': client_id, 'redirect_uri': redirect_uri, 'response_type': 'code',
        'scope': 'openid email', 'state': state, 'code_challenge': challenge,
        'code_challenge_method': 'S256',
    })
    response = RedirectResponse('https://accounts.google.com/o/oauth2/v2/auth?' + params)
    response.set_cookie(FLOW_COOKIE, state + '.' + verifier, max_age=600, httponly=True,
                        samesite='lax', secure=os.getenv('COOKIE_SECURE') == 'true', path=OAUTH_PATH)
    return response


def google_json(request):
    with urlopen(request, timeout=10) as response:
        return json.load(response)


@router.get('/google/callback')
def google_callback(code: str = '', state: str = '', modelmind_google_flow: str = Cookie('')):
    studio = os.getenv('WEB_ORIGIN', 'http://localhost:3000').rstrip('/') + '/studio'
    login_path = '/admin/login' if modelmind_google_flow.startswith('admin-') else '/studio/login'
    failure = RedirectResponse(os.getenv('WEB_ORIGIN', 'http://localhost:3000').rstrip('/') + login_path + '?auth=google-failed', status_code=303)
    failure.delete_cookie(FLOW_COOKIE, path=OAUTH_PATH)
    config = google_settings()
    expected, _, verifier = modelmind_google_flow.partition('.')
    valid_state = bool(state and expected and state.isascii() and expected.isascii() and hmac.compare_digest(state, expected))
    if not (config and code and verifier and valid_state):
        return failure
    client_id, client_secret, redirect_uri = config
    try:
        tokens = google_json(Request('https://oauth2.googleapis.com/token', data=urlencode({
            'code': code, 'client_id': client_id, 'client_secret': client_secret,
            'redirect_uri': redirect_uri, 'grant_type': 'authorization_code', 'code_verifier': verifier,
        }).encode(), headers={'Content-Type': 'application/x-www-form-urlencoded'}))
        profile = google_json(Request('https://openidconnect.googleapis.com/v1/userinfo',
                                      headers={'Authorization': 'Bearer ' + tokens['access_token']}))
        subject = profile['sub']
        if not isinstance(subject, str) or not subject:
            return failure
    except (URLError, TimeoutError, ValueError, TypeError, KeyError):
        return failure

    username = 'google:' + hashlib.sha256(subject.encode()).hexdigest()
    email = profile.get('email')
    display_name = email[:254] if profile.get('email_verified') is True and isinstance(email, str) else 'Google account'
    response = RedirectResponse(studio, status_code=303)
    response.delete_cookie(FLOW_COOKIE, path=OAUTH_PATH)
    with connect() as db:
        salt = secrets.token_bytes(16)
        db.execute(
            'INSERT INTO users (username,salt,hash,display_name) VALUES (%s,%s,%s,%s) '
            'ON CONFLICT (username) DO UPDATE SET display_name=EXCLUDED.display_name',
            (username, salt, secrets.token_bytes(64), display_name),
        )
        if is_admin(db, username):
            response.headers["location"] = os.getenv("WEB_ORIGIN", "http://localhost:3000").rstrip("/") + "/admin"
        issue(db, username, response)
    return response




