/**
 * 路由切换轻柔过渡占位：
 * 渲染在持久书脊与宣纸书卷内部，仅在冷加载等待服务端数据时呈现，避免页面卡死或闪烁。
 */
export default function Loading() {
  return (
    <div className="space-y-8 py-8 animate-pulse" aria-busy="true" aria-label="页面加载中">
      <div className="flex items-end justify-between gap-6 border-b border-border pb-6">
        <div className="space-y-2.5 w-48">
          <div className="h-3 w-28 bg-border/60" />
          <div className="h-3 w-40 bg-border/40" />
        </div>
        <div className="h-16 w-8 bg-border/50" />
      </div>
      <div className="space-y-5">
        <div className="h-4 w-3/4 bg-border/50" />
        <div className="h-3 w-full bg-border/35" />
        <div className="h-3 w-5/6 bg-border/35" />
      </div>
      <div className="space-y-5 pt-4">
        <div className="h-4 w-2/3 bg-border/50" />
        <div className="h-3 w-full bg-border/35" />
        <div className="h-3 w-4/5 bg-border/35" />
      </div>
    </div>
  );
}
