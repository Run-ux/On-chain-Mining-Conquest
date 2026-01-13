# On-chain Mining Conquest（链上矿点争夺）

基于本地 Ganache 测试链的链游原型（MVP）：矿点占领 / 争夺 / 时间产出 / 主动撤出。

## 目录结构

- `contracts/`：Hardhat + Solidity 合约与测试
- `frontend/`：Vue 3 + Vite + ethers.js 前端
- `backend/`：FastAPI 后端（排行榜/历史记录/事件同步）

## 快速开始（本地）

### 1) 启动 Ganache

- 使用 Ganache GUI 或 CLI（保持 RPC 为 `http://127.0.0.1:8545`，chainId `1337`）。

### 2) 合约：安装、测试、部署

```bash
cd contracts
npm install
npx hardhat test
npm run deploy:ganache
```

部署脚本会把合约地址与 ABI 导出到：`frontend/src/contracts/`。

### 3) 前端：安装与运行

```bash
cd frontend
npm install
npm run dev
```

浏览器使用 MetaMask 连接本地 Ganache 网络，并导入 Ganache 生成的测试账户私钥。

### 4) 后端：安装与运行

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

后端默认使用 MySQL（SQLAlchemy + PyMySQL）。请先准备 MySQL 并创建数据库：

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

然后配置连接（可放在 `backend/.env`，参考 `backend/.env.example`；或启动前设置环境变量）：

```bash
export DATABASE_URL='mysql+pymysql://omc:<YOUR_PASSWORD>@127.0.0.1:3306/onchain_mining_conquest?charset=utf8mb4'
```

如果你坚持使用 `root` 账号：请确保 `root` 不是 `auth_socket` 认证（否则会报 `1698 Access denied`）。具体操作见 [backend/README.md](backend/README.md)。

## 说明

- 质押资产：使用原生 ETH（`msg.value`）质押，避免“代币初始为 0 无法质押”的冷启动问题。
- 产出奖励：合约按时间结算铸造 `GoldToken`。

详细规则见：`plan.md`。
