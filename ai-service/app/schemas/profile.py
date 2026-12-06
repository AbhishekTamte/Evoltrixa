from typing import Literal, Optional
from pydantic import BaseModel, Field

class Skill(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    level: Optional[int] = Field(None, ge=1, le=4)  # 1 beginner .. 4 expert; None = not stated
    category: str = Field("", max_length=200)

class Education(BaseModel):
    institution: str = ""
    degree: str = ""
    branch: str = ""
    graduation_year: str = ""
    score: str = ""
    coursework: list[str] = []

class Experience(BaseModel):
    company: str = ""
    role: str = ""
    duration: str = ""
    description: str = ""

class Project(BaseModel):
    name: str = ""
    description: str = ""
    technologies: list[str] = []
    github_url: str = ""

class Profile(BaseModel):
    full_name: str = ""
    headline: str = Field("", max_length=200)
    email: str = ""
    phone: str = ""
    location: str = ""
    links: list[str] = []
    summary: str = ""
    skills: list[Skill] = Field(default=[], max_length=200)
    interests: list[str] = []
    preferred_domains: list[str] = []
    education: list[Education] = []
    experience: list[Experience] = []
    projects: list[Project] = []
    certifications: list[str] = []
    activities: list[str] = []
