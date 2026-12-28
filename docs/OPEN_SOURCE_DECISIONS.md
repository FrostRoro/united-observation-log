# 开源组件决策记录

格式见 `docs/OPEN_SOURCE_SOURCING.md`。只记录已经检索或评估过的方向；未评估的候选不写成结论。

## 2026-12-28 — 图片前端压缩（已采用）

- 需求：在上传前对 JPG/PNG/WebP 做浏览器端缩放和压缩，降低 R2 存储与首屏加载压力。
- 候选：
  - [Donaldcwl/browser-image-compression](https://github.com/Donaldcwl/browser-image-compression)：MIT，约 1.7k stars，2.0.2；支持目标文件大小自适应、Web Worker、EXIF 方向、WebP。
  - [fengyuanchen/compressorjs](https://github.com/fengyuanchen/compressorjs)：MIT，约 5.8k stars，1.4.0，维护活跃；但本身按固定质量压缩，要达到 1MB 目标需要额外写尺寸/质量循环。
  - [nodeca/pica](https://github.com/nodeca/pica)：MIT，约 4.1k stars，维护活跃；优势是高画质缩放，不是按目标文件大小压缩。
- 结论：**采用 browser-image-compression 2.0.2**，并用本地 `libURL` 替代默认的 jsDelivr CDN，避免国内网络和离线场景依赖 CDN。
- 采用理由：直接支持 `maxSizeMB`，有 Web Worker 和 EXIF 处理，代码改动小；`compressorjs`/`pica` 需要额外实现目标文件大小循环。
- 迁移范围：`ImageUploadField` 在调用 `apiUploadImage` 前压缩；输入上限 10MB，目标约 1MB，安全上限 2MB；服务端同步收紧到 2MB。
- 验证方式：生成大尺寸高体积图片，在浏览器端上传，检查压缩后大小和上传结果。
- 实测结果：10.4MB、5000×3500 的 JPEG，在 staging 页面经 Web Worker 压缩为 3314×2319、886KB 的 WebP，保持宽高比；随后正常上传到 R2 并通过自定义域名访问。
- 许可证与合规备注：MIT；保留服务端文件头和类型校验；压缩不替代内容审核。

## 2026-12-28 — 活动封面裁剪

- 需求：活动封面上传后允许用户自行裁剪，用于活动卡片和详情页头图。
- 候选：
  - [ValentinH/react-easy-crop](https://github.com/ValentinH/react-easy-crop)：MIT，约 2.8k stars，6.3.0；React 组件，支持裁剪、缩放和固定宽高比。
  - [dominictobias/react-image-crop](https://github.com/dominictobias/react-image-crop)：ISC，约 4.1k stars，12.0.1；响应式，支持自由裁剪，但需要自己组织弹窗和缩放体验。
  - [fengyuanchen/cropperjs](https://github.com/fengyuanchen/cropperjs)：MIT，约 13.9k stars；功能更全，但 React 集成为命令式，接入成本更高。
- 结论：**采用 react-easy-crop**，活动封面按 16:9 裁剪；裁剪在压缩、上传之前完成。
- 采用理由：组件化、支持移动端拖动/缩放、体积可接受，直接符合活动封面的固定比例需求。
- 验证方式：上传活动封面，打开裁剪弹窗，调整位置/缩放后确认；检查输出宽高比和上传结果。
- 实测结果：2000×1500 的静态图在裁剪弹窗中按 16:9 裁剪，输出 2000×1125 WebP，压缩后 48KB，正常上传。
- 额外校验：动态 WebP 在打开裁剪弹窗之前即被拒绝，服务端也做 APNG / 动画 WebP 检测。
- 许可证与合规备注：MIT；依赖 normalize-wheel；保留裁剪前静态图校验。

