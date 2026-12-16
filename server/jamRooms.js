const crypto = require('crypto');

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class JamRoomManager {
  constructor() {
    this.rooms = new Map(); // code -> room
  }

  generateRoomCode() {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
    }
    return this.rooms.has(code) ? this.generateRoomCode() : code;
  }

  getActiveRoomCount() {
    return this.rooms.size;
  }

  getRoomPublicState(room) {
    const now = Date.now();
    const effectivePositionMs = room.playback.isPlaying
      ? room.playback.positionMs + (now - room.playback.updatedAt)
      : room.playback.positionMs;

    return {
      code: room.code,
      hostId: room.hostId,
      createdAt: room.createdAt,
      serverNow: now,
      playback: {
        track: room.playback.track,
        isPlaying: room.playback.isPlaying,
        positionMs: Math.max(0, effectivePositionMs),
        updatedAt: now,
      },
      queue: room.queue,
      members: Array.from(room.members.values()).map((m) => ({
        id: m.id,
        name: m.name,
        isHost: m.id === room.hostId,
        joinedAt: m.joinedAt,
      })),
    };
  }

  broadcast(room, payload, excludeMemberId = null) {
    const raw = JSON.stringify(payload);
    for (const member of room.members.values()) {
      if (excludeMemberId && member.id === excludeMemberId) continue;
      if (member.ws && member.ws.readyState === 1) {
        member.ws.send(raw);
      }
    }
  }

  attachClient(ws) {
    const clientId = crypto.randomBytes(6).toString('hex');
    let currentRoomCode = null;

    const send = (payload) => {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify(payload));
      }
    };

    const leaveCurrentRoom = () => {
      if (!currentRoomCode) return;
      const room = this.rooms.get(currentRoomCode);
      if (!room) {
        currentRoomCode = null;
        return;
      }
      const leaving = room.members.get(clientId);
      room.members.delete(clientId);

      if (room.members.size === 0) {
        this.rooms.delete(currentRoomCode);
      } else {
        if (room.hostId === clientId) {
          const nextHost = room.members.values().next().value;
          room.hostId = nextHost.id;
        }
        this.broadcast(room, {
          type: 'ROOM_STATE',
          room: this.getRoomPublicState(room),
          event: leaving ? `${leaving.name} left the jam` : 'A listener left',
        });
      }
      currentRoomCode = null;
    };

    ws.on('message', (rawMsg) => {
      let msg;
      try {
        msg = JSON.parse(rawMsg.toString());
      } catch {
        return send({ type: 'ERROR', message: 'Invalid JSON message' });
      }

      switch (msg.type) {
        case 'PING': {
          return send({ type: 'PONG', clientTime: msg.clientTime || Date.now(), serverNow: Date.now() });
        }

        case 'CREATE_ROOM': {
          leaveCurrentRoom();
          const code = this.generateRoomCode();
          const name = (msg.name || 'Host').trim().slice(0, 24) || 'Host';
          const initialTrack = msg.track || null;
          const now = Date.now();
          const room = {
            code,
            hostId: clientId,
            createdAt: now,
            playback: {
              track: initialTrack,
              isPlaying: Boolean(initialTrack && msg.isPlaying),
              positionMs: Number(msg.positionMs || 0),
              updatedAt: now,
            },
            queue: Array.isArray(msg.queue) ? msg.queue.slice(0, 50) : [],
            members: new Map([
              [
                clientId,
                {
                  id: clientId,
                  name,
                  ws,
                  joinedAt: now,
                },
              ],
            ]),
          };
          this.rooms.set(code, room);
          currentRoomCode = code;
          return send({
            type: 'ROOM_JOINED',
            memberId: clientId,
            room: this.getRoomPublicState(room),
          });
        }

        case 'JOIN_ROOM': {
          const code = (msg.code || '').trim().toUpperCase();
          const room = this.rooms.get(code);
          if (!room) {
            return send({ type: 'ERROR', message: `Jam room "${code}" was not found.` });
          }
          leaveCurrentRoom();
          const name = (msg.name || 'Listener').trim().slice(0, 24) || 'Listener';
          room.members.set(clientId, {
            id: clientId,
            name,
            ws,
            joinedAt: Date.now(),
          });
          currentRoomCode = code;
          const state = this.getRoomPublicState(room);
          send({ type: 'ROOM_JOINED', memberId: clientId, room: state });
          this.broadcast(
            room,
            {
              type: 'ROOM_STATE',
              room: state,
              event: `${name} joined the jam`,
            },
            clientId
          );
          return;
        }

        case 'LEAVE_ROOM': {
          leaveCurrentRoom();
          return send({ type: 'ROOM_LEFT' });
        }

        case 'SET_TRACK': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          const member = room.members.get(clientId);
          room.playback = {
            track: msg.track || null,
            isPlaying: msg.isPlaying !== undefined ? Boolean(msg.isPlaying) : true,
            positionMs: Number(msg.positionMs || 0),
            updatedAt: Date.now(),
          };
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
            event: `${member?.name || 'Someone'} put on "${msg.track?.title || 'a track'}"`,
          });
          return;
        }

        case 'PLAY': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          room.playback.isPlaying = true;
          if (typeof msg.positionMs === 'number') {
            room.playback.positionMs = Math.max(0, msg.positionMs);
          }
          room.playback.updatedAt = Date.now();
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
          });
          return;
        }

        case 'PAUSE': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          const now = Date.now();
          const computedPos =
            typeof msg.positionMs === 'number'
              ? msg.positionMs
              : room.playback.isPlaying
              ? room.playback.positionMs + (now - room.playback.updatedAt)
              : room.playback.positionMs;
          room.playback.isPlaying = false;
          room.playback.positionMs = Math.max(0, computedPos);
          room.playback.updatedAt = now;
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
          });
          return;
        }

        case 'SEEK': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          room.playback.positionMs = Math.max(0, Number(msg.positionMs || 0));
          room.playback.updatedAt = Date.now();
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
          });
          return;
        }

        case 'ADD_TO_QUEUE': {
          const room = this.rooms.get(currentRoomCode);
          if (!room || !msg.track) return;
          const member = room.members.get(clientId);
          room.queue.push(msg.track);
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
            event: `${member?.name || 'Someone'} queued "${msg.track.title}"`,
          });
          return;
        }

        case 'NEXT_TRACK': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          const next = room.queue.shift();
          if (next) {
            room.playback = {
              track: next,
              isPlaying: true,
              positionMs: 0,
              updatedAt: Date.now(),
            };
          } else {
            room.playback.isPlaying = false;
            room.playback.positionMs = 0;
            room.playback.updatedAt = Date.now();
          }
          this.broadcast(room, {
            type: 'ROOM_STATE',
            room: this.getRoomPublicState(room),
          });
          return;
        }

        case 'REACTION': {
          const room = this.rooms.get(currentRoomCode);
          if (!room) return;
          const member = room.members.get(clientId);
          this.broadcast(room, {
            type: 'REACTION',
            id: crypto.randomBytes(4).toString('hex'),
            senderId: clientId,
            senderName: member?.name || 'Listener',
            emoji: (msg.emoji || '🔥').slice(0, 8),
            message: (msg.message || '').slice(0, 140),
            createdAt: Date.now(),
          });
          return;
        }

        default:
          send({ type: 'ERROR', message: `Unknown message type: ${msg.type}` });
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  }
}

module.exports = { JamRoomManager };
