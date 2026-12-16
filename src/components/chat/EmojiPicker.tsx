import { useState } from 'react';
import { Smile } from 'lucide-react';
import { Button } from '../ui/button.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.tsx';

const EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Reactions',
    emojis: ['😀', '😄', '😊', '🙂', '😉', '😎', '🤔', '😅', '😂', '🙌', '👏', '👍', '👎', '❤️', '🔥', '🎉'],
  },
  {
    label: 'Study & Work',
    emojis: ['💻', '📚', '📝', '📌', '✅', '❌', '⚡', '💡', '🔍', '📊', '🧩', '🚀', '☕', '⏱️', '🤝', '👋'],
  },
];

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  disabled?: boolean;
}

export function EmojiPicker({ onSelect, disabled }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label="Insert emoji"
          className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <Smile className="h-[18px] w-[18px]" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-3">
        <div className="space-y-3">
          {EMOJI_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{group.label}</p>
              <div className="grid grid-cols-8 gap-0.5">
                {group.emojis.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onSelect(emoji);
                      setOpen(false);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-base transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label={`Insert ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
