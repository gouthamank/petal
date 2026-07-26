import { useSpeaking } from '@/hooks/useSpeaking';
import type { ChannelDef, VoiceMembers } from '@/hooks/useChannels';
import type { PeerState } from '@/hooks/useVoiceChannel';

function HashIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4 shrink-0"
    >
      <path
        fillRule="evenodd"
        d="M11.097 1.515a.75.75 0 0 1 .589.882L10.666 7.5h4.568l.535-2.986a.75.75 0 1 1 1.47.264L16.745 7.5h2.005a.75.75 0 0 1 0 1.5h-2.27l-.672 3.75h2.042a.75.75 0 0 1 0 1.5h-2.308l-.535 2.986a.75.75 0 0 1-1.47-.264l.479-2.722H9.768l-.535 2.986a.75.75 0 0 1-1.47-.264l.479-2.722H5.75a.75.75 0 0 1 0-1.5h2.762l.672-3.75H7.197a.75.75 0 0 1 0-1.5h2.492l.535-2.986a.75.75 0 0 1 .873-.589ZM10.033 9l-.672 3.75h4.567L14.6 9h-4.567Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-4 h-4 shrink-0"
    >
      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
      <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.06Z" />
    </svg>
  );
}

function MicOffDotIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className="w-3 h-3"
    >
      <path
        fillRule="evenodd"
        d="M2.47 2.47a.75.75 0 0 1 1.06 0l18 18a.75.75 0 1 1-1.06 1.06l-18-18a.75.75 0 0 1 0-1.06Z"
        clipRule="evenodd"
      />
      <path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25c0 .056-.002.112-.005.167L8.25 5.43V4.5ZM6 12.75a.75.75 0 0 0-1.5 0v.012c0 .358.028.712.082 1.058A6.76 6.76 0 0 0 10.5 19.2v1.55H8.25a.75.75 0 0 0 0 1.5h7.5a.75.75 0 0 0 0-1.5H13.5V19.2a6.752 6.752 0 0 0 3.784-2.008l-1.062-1.062A5.25 5.25 0 0 1 6.77 14.49L6 13.72v-.97Z" />
    </svg>
  );
}

// Renders one member row with a live speaking indicator dot.
// stream may be null if we're not in the same channel (dot stays green/static).
interface VoiceMemberProps {
  name: string;
  stream: MediaStream | null;
  audioMuted: boolean;
}

function VoiceMember({ name, stream, audioMuted }: VoiceMemberProps) {
  const speaking = useSpeaking(stream ?? null, audioMuted);
  return (
    <li className="text-xs text-sol-base1 py-0.5 flex items-center gap-1.5">
      <span
        className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors duration-150 ${
          speaking ? 'bg-sol-cyan' : 'bg-sol-green'
        }`}
      />
      <span className={`transition-colors duration-150 ${speaking ? 'text-sol-base01' : ''}`}>
        {name}
      </span>
    </li>
  );
}

interface SidebarProps {
  textChannels: ChannelDef[];
  voiceChannels: ChannelDef[];
  voiceMembers: VoiceMembers;
  activeTextChannelId: string | null;
  activeVoiceChannelId: string | null;
  onSelectTextChannel: (id: string) => void;
  onJoinVoiceChannel: (id: string) => void;
  username: string;
  audioMuted: boolean;
  localStream: MediaStream | null;
  peers: Map<string, PeerState>; // only populated when in voice
  isOpen?: boolean; // mobile drawer open state; ignored at md+ where the sidebar is static
}

interface StreamInfo {
  stream: MediaStream;
  audioMuted: boolean;
}

export default function Sidebar({
  textChannels,
  voiceChannels,
  voiceMembers,
  activeTextChannelId,
  activeVoiceChannelId,
  onSelectTextChannel,
  onJoinVoiceChannel,
  username,
  audioMuted,
  localStream,
  peers,
  isOpen = false,
}: SidebarProps) {
  // Build a username→{stream,audioMuted} lookup from the peers we can hear
  const streamByUsername: { [username: string]: StreamInfo } = {};
  if (peers) {
    for (const peer of peers.values()) {
      streamByUsername[peer.username] = {
        stream: peer.stream,
        audioMuted: peer.audioMuted ?? false,
      };
    }
  }
  // Include ourselves
  if (username && localStream) {
    streamByUsername[username] = { stream: localStream, audioMuted };
  }

  return (
    <div
      className={`fixed inset-y-0 left-0 z-40 w-56 h-full bg-sol-base2 border-r border-sol-base1/30 flex flex-col select-none transform transition-transform duration-200 md:static md:shrink-0 md:translate-x-0 ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      {/* App name */}
      <div className="h-12 flex items-center px-4 border-b border-sol-base1/30 shrink-0">
        <span className="text-sol-base01 font-semibold text-base tracking-tight">Petal</span>
      </div>

      <div className="flex-1 overflow-y-auto py-3">
        {/* Text channels */}
        <div className="mb-4">
          <p className="text-xs font-semibold text-sol-base1 uppercase tracking-wider px-4 mb-1">
            Text Channels
          </p>
          {textChannels.map((ch) => {
            const isActive = ch.id === activeTextChannelId;
            return (
              <button
                key={ch.id}
                onClick={() => onSelectTextChannel(ch.id)}
                className={`w-full flex items-center gap-2 px-4 py-1.5 text-sm rounded-md mx-0 transition-colors text-left ${
                  isActive
                    ? 'bg-sol-base1/20 text-sol-base01 font-medium'
                    : 'text-sol-base00 hover:bg-sol-base1/10 hover:text-sol-base01'
                }`}
              >
                <HashIcon />
                {ch.name}
              </button>
            );
          })}
        </div>

        {/* Voice channels */}
        <div>
          <p className="text-xs font-semibold text-sol-base1 uppercase tracking-wider px-4 mb-1">
            Voice Channels
          </p>
          {voiceChannels.map((ch) => {
            const isActive = ch.id === activeVoiceChannelId;
            const members = voiceMembers[ch.id] ?? [];
            return (
              <div key={ch.id}>
                <button
                  onClick={() => onJoinVoiceChannel(ch.id)}
                  className={`w-full flex items-center gap-2 px-4 py-1.5 text-sm rounded-md transition-colors text-left ${
                    isActive
                      ? 'bg-sol-cyan/15 text-sol-cyan font-medium'
                      : 'text-sol-base00 hover:bg-sol-base1/10 hover:text-sol-base01'
                  }`}
                >
                  <SpeakerIcon />
                  {ch.name}
                </button>
                {members.length > 0 && (
                  <ul className="ml-9 mb-1">
                    {members.map((name) => {
                      const info = streamByUsername[name];
                      return (
                        <VoiceMember
                          key={name}
                          name={name}
                          stream={info?.stream ?? null}
                          audioMuted={info?.audioMuted ?? false}
                        />
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Current user strip */}
      {username && (
        <div className="h-12 border-t border-sol-base1/30 flex items-center gap-2 px-4 shrink-0">
          <span className="w-2 h-2 rounded-full bg-sol-green shrink-0" />
          <span className="text-sm text-sol-base01 truncate flex-1">{username}</span>
          {audioMuted && (
            <span className="text-sol-red" title="Mic muted">
              <MicOffDotIcon />
            </span>
          )}
        </div>
      )}
    </div>
  );
}
