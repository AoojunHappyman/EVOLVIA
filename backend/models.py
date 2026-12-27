from typing import Annotated, Literal
from uuid import UUID
from pydantic import BaseModel, AwareDatetime, ConfigDict, Field, model_validator

Count = Annotated[int, Field(strict=True, ge=0, le=9007199254740991)]
Percent = Annotated[int, Field(strict=True, ge=0, le=100)]
Rate = Annotated[float, Field(ge=0, le=1)]


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Config(Model, strict=True):
    version: Literal[1]
    controller: Literal["rules", "random", "neural"]
    decisionHz: Literal[5, 10, 15, 30]
    sharedBrain: bool
    brainScale: int = Field(ge=0, le=200)
    brainRate: Percent
    brainStrength: Percent
    population: int = Field(ge=1, le=1000)
    abundance: Percent
    regeneration: int = Field(ge=0, le=50)
    mutation: Percent
    strength: Percent
    variation: Percent
    shockTick: int = Field(ge=0, le=1000000)
    shockLoss: Percent
    temperature: int = Field(ge=-20, le=60)
    seed: int = Field(ge=0, le=999999999)
    width: int = Field(ge=400, le=12000)
    height: int = Field(ge=400, le=12000)
    maxPopulation: int = Field(ge=1, le=5000)
    maxFood: int = Field(ge=0, le=10000)
    cellSize: int = Field(ge=20, le=1000)
    lifespan: int = Field(ge=1, le=86400)
    maturity: int = Field(ge=1, le=86400)
    cooldown: int = Field(ge=1, le=86400)
    transfer: Rate
    threshold: Rate
    restThreshold: Rate
    activityCost: Rate
    nutrition: int = Field(ge=1, le=1000)

    @model_validator(mode="after")
    def bounds(self):
        if self.population > self.maxPopulation or not 0 < self.transfer < self.threshold:
            raise ValueError("Invalid world limits")
        return self


class Assist(Model):
    type: Literal["ASSIST"]
    tick: Count
    power: Literal["food", "cool"]


class Update(Model):
    type: Literal["UPDATE_CONFIG"]
    tick: Count
    config: Config


class Point(Model):
    schema_version: Literal[1] = Field(alias="schema")
    engine: Literal["5.5.0"]
    initial: Config
    tick: Count
    mission: Literal[0, 1, 2] | None
    speed: Literal[0.5, 1, 2, 5]
    edits: list[Annotated[Assist | Update, Field(discriminator="type")]] = Field(max_length=100000)
    rng: Count
    state: str = Field(min_length=1)
    population: Count = Field(le=5000)
    births: Count
    deaths: Count
    dots: list[tuple[float, float]] = Field(max_length=5000)

    @model_validator(mode="after")
    def journal(self):
        previous = 0
        for edit in self.edits:
            if not previous <= edit.tick <= self.tick or isinstance(edit, Assist) != (self.mission is not None):
                raise ValueError("Invalid journal")
            previous = edit.tick
        return self


class World(Model):
    id: UUID
    experimentId: UUID
    experimentName: str | None = Field(default=None, min_length=1, max_length=100)
    runId: UUID
    name: str = Field(min_length=1, max_length=80, pattern=r"\S")
    started: AwareDatetime
    updated: AwareDatetime
    ended: AwareDatetime | None
    phase: Literal["PAUSED", "EXTINCT", "FINISHED"]
    favorite: str | None = Field(default=None, pattern=r"^ORG-[0-9]+$")
    point: Point
