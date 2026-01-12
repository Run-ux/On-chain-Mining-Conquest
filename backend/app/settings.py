from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # 默认使用本地 MySQL；也可通过环境变量 DATABASE_URL 覆盖
    # 例：mysql+pymysql://user:pass@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4
    database_url: str = (
        "mysql+pymysql://root:@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4"
    )


settings = Settings()
