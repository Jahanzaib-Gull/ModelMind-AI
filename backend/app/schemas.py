from typing import Literal
from pydantic import BaseModel, Field

Task = Literal['auto', 'classification', 'regression']


class SearchOptions(BaseModel):
    task: Task = 'auto'
    strategy: Literal['agent', 'grid', 'random'] = 'agent'
    metric: str = ''
    patience: int = Field(0, ge=0, le=40)
    trials: int = Field(12, ge=1, le=40)
    seconds: int = Field(60, ge=1, le=300)
    cost_weight: float = Field(.15, ge=0, le=1)
    cv_folds: int = Field(0, ge=0, le=10)
