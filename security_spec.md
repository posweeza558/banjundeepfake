# CyberRescue Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Private user emails live strictly in `/users/{userId}` and can only be read/written by `request.auth.uid == userId`. Search by User ID or display name uses non-PII `/userDirectory/{userId}`.
2. **Owner-Only Protection Settings**: `/userSettings/{userId}` stores app-level (`chatRiskDetection`, `deepfakeDetection`, `threatNotifications`) and per-chat (`chatProtections` map) settings strictly scoped to `request.auth.uid == userId`.
3. **Duplicate-Safe Friend Requests**: `/friendRequests/{requestId}` uses deterministic ID `fromUid_toUid`. Only `fromUid` can create (`status: 'pending'`), only `toUid` can accept/reject, and no duplicate request can exist when users are already friends.
4. **Atomic Friendships**: `/friendships/{friendshipId}` uses canonical sorted ID `userA_userB` (`userA < userB`) and can only be created in the same batch as accepting a `friendRequest` via `getAfter()`.
5. **Canonical 1-on-1 Chats**: `/chats/{chatId}` uses sorted ID `participantA_participantB` (`participantA < participantB`) with strictly 2 participants and per-participant read timestamps (`participantALastReadAt`, `participantBLastReadAt`).
6. **Master Gate & Atomicity on Messages**: `/chats/{chatId}/messages/{messageId}` verifies membership in parent `/chats/{chatId}`, enforces `senderId == request.auth.uid`, and enforces atomic parent update via `getAfter()`.
7. **Temporal & Schema Integrity**: Server timestamps (`request.time`), strict `.size()` bounds, regex IDs (`^[a-zA-Z0-9_\-]+$`), and `hasOnly()` key guards across all creates/updates.
8. **Backward Compatibility**: Existing `/conversations/{conversationId}`, `/conversations/{conversationId}/messages/{messageId}`, and `/securityAlerts/{alertId}` rules remain intact.

## 2. Adversarial Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **PII Snooping**: User B reads `/users/userA`.
2. **Settings Tampering**: User B updates `/userSettings/userA`.
3. **Self Friend Request**: User A creates `/friendRequests/userA_userA`.
4. **Sender Self-Accept**: User A creates a request to User B and updates `status: 'accepted'` as User A.
5. **Spoofed Friendship**: User A creates `/friendships/userA_userB` without an accepted `friendRequest`.
6. **Friend Request Snooping**: User C lists `/friendRequests` containing `userA` and `userB`.
7. **Chat Eavesdropping**: User C reads `/chats/userA_userB/messages`.
8. **Read-Receipt Spoofing**: User A updates `participantBLastReadAt` in `/chats/userA_userB`.
9. **Message Sender Impersonation**: User A writes a message in `/chats/userA_userB/messages` with `senderId: "userB"`.
10. **Non-Atomic Message Write**: User A writes a message without updating `/chats/userA_userB.updatedAt`.
11. **Shadow Field Injection**: User A creates `/userSettings/userA` with extra field `isAdmin: true`.
12. **Payload Flooding**: User A sends a message with `text` > 2000 characters or invalid `chatId`.
