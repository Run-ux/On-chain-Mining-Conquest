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

强烈建议创建专用 MySQL 用户用于应用连接（不要用 `root`，在 Ubuntu/Debian 上常见 `root` 为 `auth_socket`，会导致 1698 拒绝连接）：

```sql
-- 进入 MySQL：sudo mysql
CREATE USER 'omc'@'localhost' IDENTIFIED BY '<YOUR_PASSWORD>';
GRANT ALL PRIVILEGES ON onchain_mining_conquest.* TO 'omc'@'localhost';
FLUSH PRIVILEGES;
```

然后配置连接（推荐放在 `backend/.env`，可参考 `backend/.env.example`）：

```bash
export DATABASE_URL='mysql+pymysql://omc:<YOUR_PASSWORD>@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4'
```

### 继续使用 root（不推荐，但可用）

如果你坚持使用 `root` + 密码从应用侧连接，需要确保 `root` 账号不是 `auth_socket` 认证（否则会报 `1698 Access denied`）。

1) 查看 root 当前认证插件：

```sql
-- 进入 MySQL：sudo mysql
SELECT user, host, plugin FROM mysql.user WHERE user = 'root';
```

2) 若 plugin 为 `auth_socket`，切换为密码认证（示例使用 `mysql_native_password` 以兼容 PyMySQL）：

```sql
ALTER USER 'root'@'localhost' IDENTIFIED WITH mysql_native_password BY '<ROOT_PASSWORD>';
-- 如你通过 127.0.0.1 连接（TCP），建议同时确保该条目存在：
CREATE USER IF NOT EXISTS 'root'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '<ROOT_PASSWORD>';
GRANT ALL PRIVILEGES ON onchain_mining_conquest.* TO 'root'@'127.0.0.1';
FLUSH PRIVILEGES;
```

3) 配置连接串（把 `<ROOT_PASSWORD>` 替换为你的密码；如包含 `@ : / ? # &` 等字符需 URL 编码）：

```bash
export DATABASE_URL='mysql+pymysql://root:<ROOT_PASSWORD>@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4'
```
