import React, { useEffect, useState } from 'react';
import { Hash, Volume2, X } from 'lucide-react';
import { validateChannelName } from '../domain/serverState';
import type { ChannelType } from '../domain/types';

interface CreateChannelModalProps {
  isOpen: boolean;
  defaultType: ChannelType;
  onClose: () => void;
  onCreate: (name: string, type: ChannelType, topic: string) => void;
}

export const CreateChannelModal: React.FC<CreateChannelModalProps> = ({
  isOpen,
  defaultType,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<ChannelType>(defaultType);
  const [topic, setTopic] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setType(defaultType);
      setName('');
      setTopic('');
      setError(null);
    }
  }, [isOpen, defaultType]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = validateChannelName(name);
    if (!valid) {
      setError('Channel name must contain 1–32 alphanumeric characters or hyphens.');
      return;
    }
    onCreate(valid, type, topic.trim());
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Channel"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-md max-h-[92dvh] bg-[#161A22] border border-white/[0.1] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between shrink-0">
          <h2 className="font-display font-semibold text-base text-white">Create Channel</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Create Channel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType('text')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                type === 'text'
                  ? 'bg-[#4F6DF5]/15 border-[#4F6DF5] text-white'
                  : 'bg-[#0E1116] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              <Hash className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">Text Channel</div>
              <div className="text-[11px] opacity-75">Messages, files & replies</div>
            </button>
            <button
              type="button"
              onClick={() => setType('voice')}
              className={`p-3 rounded-xl border text-left transition-colors ${
                type === 'voice'
                  ? 'bg-emerald-500/15 border-emerald-500 text-white'
                  : 'bg-[#0E1116] border-white/[0.08] text-slate-400 hover:text-white'
              }`}
            >
              <Volume2 className="w-4 h-4 mb-1" />
              <div className="text-xs font-semibold">Voice Channel</div>
              <div className="text-[11px] opacity-75">Audio & screen sharing</div>
            </button>
          </div>

          <div>
            <label htmlFor="ch-name-input" className="block text-xs font-medium text-slate-300 mb-1.5">
              Channel Name
            </label>
            <input
              id="ch-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setError(null);
              }}
              placeholder={type === 'text' ? 'e.g. dev-ops' : 'e.g. Design Review'}
              className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="ch-topic-input" className="block text-xs font-medium text-slate-300 mb-1.5">
              Topic (Optional)
            </label>
            <input
              id="ch-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="What is this channel for?"
              className="w-full bg-[#0E1116] border border-white/[0.08] rounded-xl px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4F6DF5]"
            />
          </div>

          {error && <div className="text-xs text-rose-400">{error}</div>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#4F6DF5] hover:bg-[#3D5BE0] text-white text-xs font-semibold"
            >
              Create Channel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
