export type IncomingContext = {
  id: string;
  chatId: string;
  senderId: string;
  body: string;
  isGroup: boolean;
  isMentioned: boolean;
  isReplyToBot: boolean;
  hasMedia: boolean;
  fromMe: boolean;
  isSelfChat: boolean;
};
export type GroupInfo = {
  name: string;
  participantIds: string[];
  adminIds: string[];
  size: number;
};
