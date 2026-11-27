from typing import Literal
from fastapi import FastAPI
from pydantic import BaseModel
from .kiem_tra_s0 import benchmark

app = FastAPI(title="LiquidatorNet")

class StandardCase(BaseModel):
    scenario: Literal["S0"]
    collateral: Literal[10]
    debt: Literal[15000]
    price: Literal[1800]

@app.post("/api/s0")
def check_s0(config: StandardCase):
    return {"scenario": config.scenario, "results": benchmark()}

from pydantic import Field
from .abm import simulate

class AgentCase(StandardCase):
    n: int = Field(default=3, ge=1, le=30, strict=True)
    mechanism: Literal["M0"]
    reverse: bool = False
    gas: float = Field(default=2, ge=0, le=1000, allow_inf_nan=False)

@app.post("/api/abm")
def run_agents(config: AgentCase):
    phases = (750,450,150) if config.reverse else (150,450,750)
    return simulate(phases, config.gas, n=config.n)

from threading import Lock
from time import monotonic
from fastapi import HTTPException
from .live import Market

class LiveCase(AgentCase):
    mechanism: Literal["M0","M1","M2"]
    scenario: Literal["S0","S1","S2","S3","S4"]
    collateral: float = Field(gt=0, allow_inf_nan=False)
    debt: float = Field(gt=0, allow_inf_nan=False)
    price: float = Field(gt=0, allow_inf_nan=False)
    falling: bool = True
    simultaneous: bool = True
    seed: int = Field(default=1, ge=0, le=2147483647)

market = None
lock = Lock()

@app.post("/api/live/start")
def live_start(config: LiveCase):
    global market
    with lock:
        from .experiment import Experiment, prepare
        gas = config.gas
        flash = 5000 if config.scenario == "S2" else 30000
        market = Experiment(config.mechanism,config.seed,gas,flash,n=config.n,
                            simultaneous=config.simultaneous,reverse=config.reverse,
                            falling=config.falling,initial_price=config.price,
                            collateral=config.collateral,debt=config.debt,
                            shallow=config.scenario=="S4")
        choices = prepare(config.mechanism,gas,config.n)
        market.register([choice['registered'] for choice in choices])
        market.anchor = monotonic()
        market.sync()
        return market.snapshot()

@app.get("/api/live")
def live_read():
    with lock:
        if market is None:
            raise HTTPException(404)
        market.sync()
        return market.snapshot()

@app.post("/api/live/{action}")
def live_control(action: Literal["pause","resume"]):
    with lock:
        if market is None:
            raise HTTPException(404)
        market.sync()
        if action=="resume" and not market.running and market.ms<24000:
            market.anchor=monotonic()-market.ms/1000
            market.running=True
        elif action=="pause":
            market.running=False
        return market.snapshot()

from .experiment import compare
class ComparisonCase(BaseModel):
    n: int = Field(default=3,ge=1,le=30,strict=True)
    seed: int = Field(default=1,ge=0,le=2147483647)
    gas: float = Field(default=2,ge=0,le=1000,allow_inf_nan=False)
    scarce: bool = False

@app.post("/api/compare")
def comparison(config: ComparisonCase):
    return compare(config.seed,config.gas,config.scarce,n=config.n)

from .survey import survey

class SurveyCase(ComparisonCase):
    count: int = Field(default=20,ge=1,le=100)

@app.post("/api/survey")
def run_survey(config: SurveyCase):
    return survey(config.n,config.seed,config.count,config.gas,config.scarce)
