import { z } from "zod";
import type { ReplyMode } from "./env.js";

export const discordRelayEmbedSchema = z.object({
  title: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
});

export const discordRelayPayloadSchema = z.object({
  event: z.enum(["message", "reaction"]),
  route: z.string().min(1),
  guildId: z.string().nullable().optional(),
  channelId: z.string().min(1),
  parentChannelId: z.string().nullable().optional(),
  message: z.object({
    id: z.string().min(1),
    url: z.string().optional(),
    content: z.string(),
    embeds: z.array(discordRelayEmbedSchema).default([]),
    createdAt: z.string().optional(),
  }),
});

export type DiscordRelayPayload = z.infer<typeof discordRelayPayloadSchema>;

export interface DiscordRelayResponse {
  reaction?: string | null;
  reply?: {
    mode: ReplyMode;
    content: string;
    threadName?: string;
  };
}
