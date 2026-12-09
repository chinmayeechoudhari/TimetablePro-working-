from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base

from sqlalchemy.orm import sessionmaker
import os
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./app.db")

# Fix Heroku/Render/Supabase style postgres:// scheme
if DATABASE_URL and DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

is_sqlite = bool(DATABASE_URL and DATABASE_URL.startswith("sqlite"))

connect_args = (
    {"check_same_thread": False}
    if is_sqlite
    else {
        "connect_timeout": 15,
        "keepalives": 1,
        "keepalives_idle": 30,
        "keepalives_interval": 10,
        "keepalives_count": 5,
    }
)

engine_kwargs = (
    {"connect_args": connect_args}
    if is_sqlite
    else {
        "connect_args": connect_args,
        "pool_size": 4,
        "max_overflow": 2,
        "pool_timeout": 45,
        "pool_pre_ping": True,
        "pool_recycle": 240,
    }
)

engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
