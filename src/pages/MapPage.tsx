export function MapPage() {
  return (
    <section className="page map-page" aria-label="观测地图">
      <div className="map-canvas">
        <span className="map-orbit map-orbit--one" aria-hidden="true" />
        <span className="map-orbit map-orbit--two" aria-hidden="true" />
        <span className="map-glow" aria-hidden="true" />
        <div className="map-empty">
          <p className="page-eyebrow">OBSERVATION MAP</p>
          <h1>地图还没有被点亮</h1>
          <p>活动数据接入后，线下观测点会出现在这里。</p>
          <span className="empty-hint">当前为空白上线阶段</span>
        </div>
      </div>
    </section>
  )
}
