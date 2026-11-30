"""Alembic environment: schema comes from the SQLAlchemy models, URL from DATABASE_URL."""

from logging.config import fileConfig

from alembic import context
from sortivra.infrastructure.repositories.database import Base, default_database_url
from sqlalchemy import create_engine

config = context.config
if config.config_file_name:
    fileConfig(config.config_file_name)


def run_migrations_online() -> None:
    engine = create_engine(default_database_url())
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
