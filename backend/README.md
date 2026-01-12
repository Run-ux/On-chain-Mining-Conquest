# Backend

FastAPI 轻量后端（排行榜/历史记录/事件同步），不参与任何链上玩法判断。

## 运行

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

默认使用 MySQL（SQLAlchemy + PyMySQL）。请确保本机已有可用的 MySQL，并创建数据库：

```sql
CREATE DATABASE onchain_mining_conquest CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

如需自定义连接：

```bash
export DATABASE_URL='mysql+pymysql://user:pass@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4'
```
