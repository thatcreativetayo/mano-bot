import type { Message } from "whatsapp-web.js";
import type { IncomingContext, GroupInfo } from "../types.js";

export type Risk = "read" | "write" | "sensitive" | "destructive";
export type ActionContext = {
  client: import("whatsapp-web.js").Client;
  message: IncomingContext;
  raw: Message;
  group?: GroupInfo;
};
export type Action = {
  id: string;
  namespace: string;
  name: string;
  description: string;
  usage: string;
  risk: Risk;
  execute: (ctx: ActionContext, args: string) => Promise<string>;
};
