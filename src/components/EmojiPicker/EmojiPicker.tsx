import { useState } from "react";
import { EMOJI_CATEGORIES } from "@/utils/emoji-to-pixels";
import "./EmojiPicker.css";

interface EmojiPickerProps {
  onSelectEmoji: (emoji: string) => void;
  onClose: () => void;
}

export function EmojiPicker({ onSelectEmoji, onClose }: EmojiPickerProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("Hearts");
  const [customEmoji, setCustomEmoji] = useState("");

  const categories = Object.keys(
    EMOJI_CATEGORIES,
  ) as (keyof typeof EMOJI_CATEGORIES)[];

  const handleEmojiClick = (emoji: string) => {
    onSelectEmoji(emoji);
    onClose();
  };

  const handleCustomEmojiSubmit = () => {
    if (customEmoji.trim()) {
      onSelectEmoji(customEmoji.trim());
      onClose();
    }
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Modal overlay click-to-close is standard UX
    // biome-ignore lint/a11y/noStaticElementInteractions: Modal overlay needs click handler
    <div className="emoji-picker-overlay" onClick={onClose}>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: stopPropagation needed for modal */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: Modal content div */}
      <div className="emoji-picker" onClick={(e) => e.stopPropagation()}>
        <div className="emoji-picker-header">
          <h3 className="emoji-picker-title">Choose Emoji</h3>
          <button
            type="button"
            className="emoji-picker-close"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="emoji-picker-custom">
          <input
            type="text"
            placeholder="Paste any emoji..."
            value={customEmoji}
            onChange={(e) => setCustomEmoji(e.target.value)}
            className="emoji-picker-input"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleCustomEmojiSubmit();
              }
            }}
          />
          <button
            type="button"
            className="emoji-picker-submit"
            onClick={handleCustomEmojiSubmit}
          >
            Use
          </button>
        </div>

        <div className="emoji-picker-categories">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              className={`emoji-category-btn ${selectedCategory === category ? "active" : ""}`}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        <div className="emoji-picker-grid">
          {EMOJI_CATEGORIES[
            selectedCategory as keyof typeof EMOJI_CATEGORIES
          ].map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="emoji-btn"
              onClick={() => handleEmojiClick(emoji)}
              title={emoji}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
