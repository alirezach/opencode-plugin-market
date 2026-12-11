import { Plugin } from "@opencode/plugin/gui"
import { definition } from "./gui/definition"
import { setup } from "./gui/window"
import { main } from "./main"
import { styles } from "./gui/styles"

export default Plugin.define({
  ...definition,
  setup(ctx) {
    const cleanup = setup(ctx)
    const check = document.createElement("style")
    check.dataset.opencodePlugin = ctx.id
    check.textContent = styles
    document.head.append(check)

    return () => {
      check.remove()
      cleanup?.()
    }
  },
  main,
})
