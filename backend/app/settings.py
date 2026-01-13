from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # 支持在 backend/.env 里配置（不要提交到 git）
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # 默认使用本地 MySQL；也可通过环境变量 DATABASE_URL 覆盖
    # 例：mysql+pymysql://user:pass@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4
    database_url: str = (
        "mysql+pymysql://root:@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4"
    )


settings = Settings()
