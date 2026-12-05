export interface GroupMember { id: string; pn?: string; lid?: string; jid: string; mention: string; number: string; tag: string; admin: string | null }
export interface GroupPrivateOptions { publicContent?: any; useCache?: boolean; messageId?: string; concurrency?: number }
export interface GroupPrivateResult { id: string; delivered: number; devices: number }
export declare const createGroupPrivateApi: (sock: any, config?: any) => {
    sendGroupPerUser(groupJid: string, build: (member: GroupMember) => any | Promise<any>, opts?: GroupPrivateOptions & { only?: string[] }): Promise<GroupPrivateResult>;
    sendGroupPrivate(groupJid: string, content: any, opts: GroupPrivateOptions & { to: string | string[] }): Promise<GroupPrivateResult>;
};
