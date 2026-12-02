# Autofill Lab

纯前端静态、零数据上传的浏览器自动填充（Autofill）综合测试台，参考 Chromium Autofill Smoke Test 构建并扩展，可直接托管至 GitHub Pages 使用。

## 核心特性

- **硬性零上传策略**：通过 `<meta http-equiv="Content-Security-Policy">` 声明 `form-action 'none'` 与 `connect-src 'none'`，零外部 CDN 依赖；表单提交按浏览器原生 `FormData(form)` 语义在本地拦截并脱敏预览，并用 `PerformanceObserver` 实时统计外部请求数。
- **全面测试矩阵（9 大模块）**：
  1. 支付卡标准单框（`cc-exp`）与分栏下拉（`cc-exp-month` / `cc-exp-year`），配深色 ISO 比例迷你卡面与纯前端 BIN / 卡组织 / Luhn 校验；
  2. 支付卡边界与回归基线：`cc_only` 单卡号表、动态 CVC `maxlength`、手动/载入 JS 聚焦、静态初始误标基线与运行时动态改写实验台；
  3. 个人资料与动态显隐电话框（含拆分姓名、双行地址与 RTL 阿拉伯语样例）；
  4. 账单与收货双区块（`section-billing` / `section-shipping`，折叠时同步禁用收货 `<fieldset>`）；
  5. 登录（`current-password`）与注册/改密（`new-password`）；
  6. 单框与 6 格分段一次性验证码（`autocomplete="one-time-code"`，支持整串系统建议与局部粘贴）；
  7. 国际银行账号 IBAN（含常见国家长度与 Mod-97 校验）与会员卡启发式测试；
  8. 无结构历史与 `autocomplete="off"` 同构三态对照；
  9. 动态 DOM 挂载与 Open Shadow DOM 封装表单。
- **调试与视觉体验**：
  - 跟随系统 / 浅色 / 暗色三态主题（`light-dark()` + `color-scheme` 联动）；
  - 可视化「属性透视」模式（快捷键 `I`）、保留原生 / 统一 Lab 两种 `:autofill` 高亮切换、LTR/RTL 切换、点击日志双向定位字段。

## 本地预览

```bash
python -m http.server 8765 --bind 127.0.0.1
```

> 说明：浏览器对银行卡自动填充及部分凭据功能的放行取决于具体浏览器策略、配置文件及安全连接（Chrome / Edge 通常要求正式 `https://` 连接）；地址与普通表单可在本地预览。本仓库为独立非官方测试工具。
