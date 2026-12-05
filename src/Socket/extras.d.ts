/* RabbitXmd Baileys maintained distribution. Upstream notices and license are preserved in LICENSE and NOTICE.md. */
export declare const PRIVACY_MEX_IDS: Readonly<Record<string, string>>;
export declare const USERNAME_EXTRA_QUERY_IDS: Readonly<Record<string, string>>;
export declare const REPORT_REASON_CODES: Readonly<{ spam: 1; harassment: 2; impersonation: 3; scam: 4; other: 5 }>;
export type ReportReason = keyof typeof REPORT_REASON_CODES;
export type ParticipantResult = { status: string; jid: string };
export interface BanCheckResult {
    number: string;
    status: 'active' | 'banned' | 'blocked' | 'rate_limited' | 'error';
    isBanned: boolean;
    isNeedOfficialWa: boolean;
    banInfo: null | { banType: 'temporary' | 'permanent'; violationType: string | null; violationReason: string; canAppeal: boolean; appealToken: string; banTime: number | null; banDate: string | null; appealStatus: string | null; appealCreatedAt: string | null };
}
export interface WASocketExtras {
    checkStatusWA(phoneNumber: string, options?: { version?: number[]; timeoutMs?: number }): Promise<BanCheckResult>;
    fetchUserPictureInfo(jid: string): Promise<any>;
    setProfilePictureMex(imageBase64: string, type?: string): Promise<any>;
    accountLogin(phoneNumber: string): Promise<any>;
    accountLogout(phoneNumber: string, enabledBiometric?: boolean): Promise<any>;
    addMultiAccountLink(phoneNumber: string): Promise<any>;
    revokeMultiAccount(accountJid: string): Promise<any>;
    addTrustedDevice(deviceId: string, deviceName: string): Promise<any>;
    getTrustedDevices(): Promise<any>;
    untrustTrustedDevice(deviceId: string, reason?: string): Promise<any>;
    deleteTrustedDevice(deviceId: string): Promise<any>;
    fetchMobileConfig(apiVersion?: number, epRefreshId?: number, flags?: string): Promise<any>;
    linkedProfilesSet(profiles: { type: string; vid?: string; username?: string }[]): Promise<any>;
    linkedProfilesRemove(types: string[]): Promise<any>;
    linkedProfilesUpdate(profiles: { type: string; showOnProfile: boolean }[]): Promise<any>;
    migrateBlocklistLid(jids: string[], dhash?: string, dirtyAck?: boolean): Promise<any>;
    findUserByUsername(username: string, pin?: string): Promise<{ jid: string; contact: boolean } | null>;
    fetchContactUsernames(...jids: string[]): Promise<any[]>;
    checkUsernameMulti(usernames: string[]): Promise<any>;
    getUsernameRecommendations(source?: string | null): Promise<any>;
    aiGroupMetadata(jid: string): Promise<any>;
    aiGroupCreate(subject: string, participants?: string[], options?: { autoAddBot?: boolean; botUser?: string }): Promise<any>;
    aiGroupAddBot(jid: string, botUser?: string): Promise<ParticipantResult[]>;
    aiGroupParticipantsUpdate(jid: string, participants: string[], action: string): Promise<ParticipantResult[]>;
    aiGroupLeave(id: string): Promise<any>;
    aiGroupUpdateSubject(jid: string, subject: string): Promise<any>;
    aiGroupInviteCode(jid: string): Promise<string | undefined>;
    aiGroupRevokeInvite(jid: string): Promise<string | undefined>;
    aiGroupAcceptInvite(code: string): Promise<string | undefined>;
    aiGroupSettingUpdate(jid: string, setting: string): Promise<any>;
    aiGroupToggleEphemeral(jid: string, expiration?: number): Promise<any>;
    reportUser(jid: string, reason?: ReportReason, waitForAckMs?: number): Promise<boolean>;
    reportMessage(jid: string, messageId: string, reason?: ReportReason, participantJid?: string, waitForAckMs?: number): Promise<boolean>;
    reportContact(jid: string, messageKeys?: any[]): Promise<{ success: boolean; reportId?: string; error?: string }>;
    reportGroup(jid: string, messageKeys?: any[], options?: { leave?: boolean }): Promise<{ success: boolean; reportId?: string; error?: string }>;
    reportAndBlockUser(jid: string, reason?: ReportReason, options?: { waitForAckMs?: number; maxAttempts?: number; delayMs?: number; block?: boolean }): Promise<{ attempts: number; blocked: boolean }>;
    newsletterSendStatus(jid: string, content: any, options?: any): Promise<any>;
    newsletterReactStatus(jid: string, parentServerId: string | number, reaction: any, options?: any): Promise<any>;
    newsletterRevokeStatus(jid: string, statusId: string, options?: any): Promise<any>;
    newsletterFetchStatus(jid: string, options?: any): Promise<any>;
    newsletterFetchStatusUpdates(jid: string, options?: any): Promise<any>;
}
export declare const attachExtras: <T extends object>(sock: T, config?: any) => T & WASocketExtras;
