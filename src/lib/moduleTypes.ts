/**
 * The shape of one entry in src/lib/generated/registry.ts: everything the
 * Controller knows about a module, gathered from modules/<id>/.
 */

import type { CCParam } from "./paramMapTypes";
import type { PanelLayout } from "./panelLayout";

/** modules/<id>/module.json. */
export interface ModuleJson {
  /** Directory name under modules/. */
  id: string;
  /** Shown in the UI header and as the plugin's parameter group. */
  name: string;
  /** The two SysEx signature characters, "AF" for 'A','F'. */
  sysex: string;
  /** Namespace of the module's VST parameter ids. ⚠️ A released interface. */
  paramNs: string;
  /** Release asset prefix of its firmware image. */
  firmware: string;
  /** Whether the VST plugin exposes its parameters. */
  vst: boolean;
}

export interface ModuleEntry {
  info: ModuleJson;
  layout: PanelLayout;
  params: CCParam[];
}
