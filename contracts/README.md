# Contracts

Hardhat + Solidity 合约：

- `GoldToken.sol`：ERC20 奖励代币，仅 MineManager 可铸造；支持基于 `totalMinted` 的全局减产系数 `globalYieldFactor`。
- `MineNFT.sol`：ERC1155 矿点 NFT（不可转让），部署后把全部矿点 mint 给 `MineManager`。
- `MineManager.sol`：占领 / 争夺 / 产出 / 撤出核心逻辑。

## 快速使用

```bash
npm install
npx hardhat test
npm run deploy:ganache
```

部署后会导出前端所需的地址与 ABI 到 `../frontend/src/contracts/deployed.json`。
