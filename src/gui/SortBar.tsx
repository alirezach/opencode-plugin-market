import { usePlugin } from "@opencode/plugin/gui"
import type { definition } from "./definition"
import type { SortKey } from "./stats"

const OPTIONS: SortKey[] = ["updated", "stars", "downloads"]

/** Shared sort control for the plugin and skill catalogs. */
export function SortBar(props: { value: SortKey; onChange: (key: SortKey) => void }) {
  const ctx = usePlugin<typeof definition>()

  return (
    <div class="market-sort">
      <span class="market-note">{ctx.t("sort.label")}</span>
      {OPTIONS.map((key) => (
        <ctx.ui.Button
          size="small"
          variant={props.value === key ? "contrast" : "ghost"}
          onClick={() => props.onChange(key)}
        >
          {ctx.t(`sort.${key}`)}
        </ctx.ui.Button>
      ))}
    </div>
  )
}
