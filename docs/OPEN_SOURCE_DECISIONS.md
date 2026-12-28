# 开源组件决策记录

格式见 `docs/OPEN_SOURCE_SOURCING.md`。只记录已经检索或评估过的方向；未评估的候选不写成结论。

## 2026-12-28 — 图片前端压缩

- 需求：在上传前对 JPG/PNG/WebP 做浏览器端缩放和压缩，降低 R2 存储与首屏加载压力。
- 候选（待评估，暂未安装）：
  - browser-image-compression
  - compressorjs
  - pica
- 结论：**暂缓实现，先建立 GitHub 选型与评估能力**；尚未修改上传流程。
- 后续评估重点：EXIF 方向、HEIC 限制、透明通道、Web Worker、包体积、React 19 兼容性、许可证。
- 许可证与合规备注：优先宽松许可证；仍需保留服务端 5MB 和类型校验。
