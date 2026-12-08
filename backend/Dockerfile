FROM python:3.12-slim
# Layout mirrors the repository so ROOT-relative config paths resolve: /app/backend, /app/scripts, /app/data
WORKDIR /app
ARG INSTALL_ML=false
COPY backend/pyproject.toml backend/alembic.ini backend/
COPY backend/src backend/src
# editable: the app resolves backend/config and data/ from its source path, which must stay under /app
RUN pip install --no-cache-dir -e ./backend$( [ "$INSTALL_ML" = "true" ] && echo "[ml]" )
COPY backend/config backend/config
COPY backend/alembic backend/alembic
COPY scripts scripts
WORKDIR /app/backend
EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && uvicorn sortivra.main:create_app --factory --host 0.0.0.0 --port 8000"]
