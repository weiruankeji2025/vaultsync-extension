<div align="center">

![VaultSync 扩展](assets/banner.webp)

# 🔐 VaultSync 自动填写扩展

[![stars](https://img.shields.io/github/stars/weiruankeji2025/vaultsync-extension?style=for-the-badge&color=0b7cff)](https://github.com/weiruankeji2025/vaultsync-extension/stargazers)
[![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)](LICENSE)
[![网页版](https://img.shields.io/badge/网页版-VaultSync_Web-00c2ff?style=for-the-badge)](https://weiruankeji2025.github.io/vaultsync-web/)

</div>

VaultSync Web 的浏览器扩展版，解决纯网页无法自动填写的问题。与网页版共用同一套加密格式（PBKDF2-HMAC-SHA256 60 万次 + AES-256-GCM，零知识）。

Autofill companion for VaultSync Web. Same encrypted vault format, zero-knowledge.

## 安装 / Install
- Chrome/Edge：下载 `vaultsync-extension.zip`，解压到一个文件夹（解压后该文件夹里应直接能看到 `manifest.json`）→ `chrome://extensions` → 开发者模式 → 加载已解压的扩展程序 → 选择那个文件夹。确认扩展列表里版本为 **1.0.2**。
- Firefox：`about:debugging` → 临时载入附加组件 → 选择 manifest.json（未在 Firefox 实测）

## 使用 / Usage
1. 点扩展图标，在同步设置里填 Gist ID + Token 拉取，或导入加密文件
2. 输入主密码解锁（与网页版同一个）
3. 打开登录页，点扩展，匹配本站的条目排最前（标 ✓ 本站），点「自动填写」
4. 条目网址可填 `github.com` 裸域名或完整 `https://…`，子域名自动匹配

## 安全 / Security
- 主密码不存储；本地只存密文信封。解锁后明文条目暂存浏览器会话存储，**15 分钟无操作自动锁定清除**，点「锁定」立即清除，关浏览器也清除
- Gist Token 不存储，拉取用完即弃；只发往 api.github.com 与 gist.githubusercontent.com
- 权限：storage / activeTab / scripting / clipboardWrite；host 权限仅限上述两个 GitHub 域名
- 自动填写只在你点击时执行、不自动提交；**条目域名与当前网站不匹配时先弹窗警告**，防填进仿冒站
- 已知限制：登录框在 iframe 里的网站填不了（为避免把密码送进第三方框架，只注入顶层页面）；复制的密码不会自动从剪贴板清除

在线版 / Web version: https://weiruankeji2025.github.io/vaultsync-web/

---

<div align="center">

**[威软科技 weiruan.org](https://weiruan.org)** · 开源项目同步更新中

</div>
