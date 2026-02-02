# UX Best Practices for Text Replacement in Writing Assistant Browser Extensions

**Research Date:** February 2, 2026  
**Focus:** Grammarly, LanguageTool, ProWritingAid, Hemingway Editor patterns

## Executive Summary

This document synthesizes UX research and best practices for implementing text replacement feedback in writing assistant browser extensions. Based on analysis of established UX principles from Nielsen Norman Group, animation usability research, and common patterns in production writing assistants.

---

## 1. Visual Feedback for Replacements

### Key Findings

**Highlight Animation Patterns:**
- **Subtle fade-in highlights** (200-300ms) work better than jarring position shifts
- **Color coding by severity/type:**
  - Red/pink tints for errors
  - Yellow/amber for warnings/style suggestions
  - Green for successful replacements
  - Blue for informational changes
- **Duration hierarchy:** Critical > Warning > Informational

**Animation Speed Guidelines (NN/g Research):**
- **Fast animations (100-200ms):** User-triggered actions where user's attention is already focused
- **Slower animations (300-500ms):** System-initiated changes, less likely to cause jarring attention shifts
- **No animation:** Repeated actions to avoid fatigue

**Recommended Pattern:**
```
1. User clicks suggestion
2. Immediate replacement (< 100ms for direct manipulation feel)
3. Brief highlight flash (200-300ms) at replacement location
4. Gentle fade out (300-500ms)
5. Total feedback cycle: ~800ms maximum
```

### Anti-Patterns to Avoid
- ❌ Slide-in animations from periphery (triggers attention shift, distracting)
- ❌ Gratuitous animations that users must watch repeatedly
- ❌ Animations longer than 1 second for routine operations
- ❌ Position-shifting content that displaces text user is reading

---

## 2. Positioning of Feedback

### Primary Principle: Context Over Convenience

**Best Practices:**
1. **Near-cursor placement** for immediate actions
   - Position feedback 10-20px from changed text
   - Stay within viewport if possible
   - Avoid covering surrounding content user might be reading

2. **Inline indicators** for persistent state
   - Underlines or subtle highlights remain until dismissed
   - Color-coded by issue type
   - Don't interfere with text readability

3. **Avoid peripheral notifications** for replacements
   - Corner notifications cause attention shift (NN/g research on peripheral motion)
   - Reserve for system-level confirmations only
   - Users' attention should stay on their content

**Recommended Hierarchy:**
```
1. Inline highlight at exact replacement location (primary)
2. Small tooltip/badge near replaced text (2-3 seconds)
3. No persistent notification needed for successful replacements
```

---

## 3. Timing and Duration

### Research-Backed Guidelines

**Response Times (NN/g Standards):**
- **0.1 seconds:** Limit for feeling of direct manipulation
  - Text replacement must complete within this window
  - Maintains cause-and-effect relationship
  
- **1.0 seconds:** Limit for user's flow of thought
  - All feedback animations should complete well before this
  
**Recommended Durations:**
- **Text replacement:** Instant (< 50ms)
- **Highlight flash:** 200-300ms
- **Tooltip display:** 2-3 seconds (auto-dismiss)
- **Fade out:** 300-500ms
- **Error recovery message:** 4-5 seconds (with manual dismiss option)

**Frequency Considerations:**
- First replacement: Full animation sequence acceptable
- Repeated replacements in same session: Reduce animation by 30-50%
- Batch replacements: Use single summary notification instead of per-item

---

## 4. Handling Multiple Matches

### The Challenge
When suggested text appears multiple times in the document, which instance should be replaced?

### Best Practice Solutions

**1. Selection-Based (Preferred):**
```
IF user has text selected:
  - Replace only within selection
  - Highlight the specific replaced instance
ELSE:
  - Show disambiguation UI
```

**2. Proximity-Based:**
```
- Replace closest match to user's cursor position
- Show indicator: "Replaced nearest match (2 other instances found)"
- Offer "Replace all" option
```

**3. Context-Aware:**
```
- Use sentence/paragraph boundaries as context
- Replace within current editing context
- Provide clear visual feedback showing which was changed
```

**4. Explicit User Choice (Most Conservative):**
```
- Highlight all matches
- Let user click specific instance
- Prevents unexpected changes
```

### Recommended Implementation
Combine approaches:
1. If selection exists → Use selection-based
2. If unique match in paragraph → Replace automatically with feedback
3. If multiple matches → Show count badge, require user disambiguation
4. Always provide undo with clear scope indication

---

## 5. Error Handling

### Common Failure Scenarios

**1. Original Text Not Found**
- **Cause:** User edited text while suggestion was pending
- **Pattern:** 
  ```
  Show toast notification: "Text changed - suggestion no longer applies"
  Duration: 3 seconds
  Color: Neutral (not error red)
  Position: Near last known cursor position
  ```

**2. Multiple Matches (ambiguous)**
- **Pattern:**
  ```
  Show inline message: "Found 3 matches - please select text first"
  Highlight all matches with subtle indicator
  Provide "Replace all" option
  ```

**3. API/Network Failure**
- **Pattern:**
  ```
  Maintain suggestion UI with disabled state
  Show retry option
  Don't remove user's context
  Message: "Unable to apply - click to retry"
  ```

### Error Communication Best Practices
- **Be specific:** Explain what happened, not just that something failed
- **Provide recovery:** Always offer retry or alternative action
- **Non-blocking:** Don't use modal dialogs for routine errors
- **Contextual:** Show error near where action was attempted
- **Calm tone:** Avoid alarming language for common scenarios

---

## 6. Rephrase vs Grammar Corrections

### Different UX Patterns for Different Changes

**Small Corrections (Grammar/Spelling):**
- Single-click apply
- Minimal feedback (brief highlight)
- Automatic cursor repositioning
- Undo available but not prominently displayed
- Example: "their" → "there"

**Sentence Rewrites (Rephrase/Style):**
- Require confirmation or preview
- Show before/after comparison
- More prominent undo option
- Highlight changed text for 3-5 seconds
- Option to see explanation
- Example: Passive voice restructuring

**Recommended Differentiation:**
```
Grammar/Spelling:
  - Click → Apply → 300ms highlight → Done
  - Total time: < 1 second

Rephrase/Style:
  - Click → Preview panel → "Apply" button → 500ms highlight → Persistent undo for 5s
  - Total time: User-controlled
```

### Why Differentiate?
1. **User confidence:** Small fixes are low-risk; rewrites change meaning
2. **Cognitive load:** Sentence changes require comprehension
3. **Error recovery:** Bigger changes need easier undo
4. **Trust building:** Transparency for significant changes

---

## 7. Case Sensitivity

### Intelligent Matching Strategies

**Best Practice: Case-Aware Replacement**
```javascript
// Match original text case pattern
Original: "the Quick brown"
Suggestion: "the fast brown"
Result: "the Fast brown" // Preserves "Quick" → "Fast" capitalization
```

**Implementation Patterns:**

1. **Preserve Original Casing:**
   - Detect if original is UPPERCASE, Titlecase, or lowercase
   - Apply same pattern to replacement
   - Most user-friendly for proper nouns, acronyms

2. **Smart Case Detection:**
   ```
   - "THE DOG" → "THE CAT" (preserve all caps)
   - "The Dog" → "The Cat" (preserve title case)
   - "the dog" → "the cat" (preserve lowercase)
   - "NASA uses" → "SpaceX uses" (preserve mixed case)
   ```

3. **Context-Aware Capitalization:**
   - Beginning of sentence → Capitalize first letter
   - Middle of sentence → Preserve suggestion's case
   - After colon/period → Apply sentence rules

**Edge Cases to Handle:**
- Acronyms in suggestions
- Proper nouns vs common nouns
- User explicitly typing unusual casing (respect it)

---

## 8. Selection-Based Replacements

### User Selection Patterns

**Priority Hierarchy:**
1. **Explicit selection:** User highlighted specific text
   - Replace only selected text
   - Ignore other matches
   - Highest confidence

2. **Cursor position:** No selection, but cursor is within/near original text
   - Replace nearest match
   - Show which instance was changed

3. **No selection:** Ambiguous context
   - Require user to select or click specific instance
   - Show all matches with indicators

### Implementation Best Practices

**Selection Detection:**
```javascript
const selection = window.getSelection();
const selectedText = selection.toString().trim();

if (selectedText.length > 0) {
  // Use selection-based replacement
  // High confidence - direct apply with minimal confirmation
} else if (cursorNearMatch(selection, originalText)) {
  // Use proximity-based replacement
  // Medium confidence - apply with clear feedback
} else {
  // Use disambiguation UI
  // Low confidence - require explicit user choice
}
```

**Visual Feedback by Confidence:**
- High (selection): Brief flash, auto-dismiss
- Medium (proximity): 2s highlight + position indicator
- Low (ambiguous): Persistent until user acknowledges

---

## 9. Undo and Recovery

### Critical UX Principle: Always Provide Escape Hatch

**Undo Patterns (NN/g Heuristic #3: User Control and Freedom):**

1. **Inline Undo Button**
   ```
   - Appears immediately after replacement
   - Visible for 5-8 seconds
   - Positioned near changed text
   - Single click to undo
   - Example: [Undo] badge/button with fade-out
   ```

2. **Keyboard Shortcut**
   ```
   - Ctrl+Z / Cmd+Z integration
   - Must work within text field context
   - Undo stack per input element
   ```

3. **Confirmation for Batch Operations**
   ```
   - "Replace all 8 instances" → Show confirmation
   - Include preview of what will change
   - Allow selective application
   ```

### Undo Scope Communication
```
Single replacement:
  "Undid change" (simple)

Multiple replacements:
  "Undid 3 changes" (quantify)

Batch operation:
  "Undid all grammar fixes in selection" (scope)
```

---

## 10. Accessibility Considerations

### Screen Reader Announcements

**Replacement Actions:**
```html
<div role="status" aria-live="polite" aria-atomic="true">
  Replaced "their" with "there"
</div>
```

**Error States:**
```html
<div role="alert" aria-live="assertive">
  Unable to apply suggestion - text was modified
</div>
```

**Batch Operations:**
```html
<div role="status" aria-live="polite">
  Applied 5 corrections. Press Ctrl+Z to undo.
</div>
```

### Keyboard Navigation
- All replacement actions accessible via keyboard
- Tab to suggestion → Enter to apply
- Escape to dismiss without applying
- Focus management: Return focus to replaced text location

### Visual Accessibility
- Sufficient color contrast (WCAG AA: 4.5:1 for text)
- Don't rely solely on color to convey meaning
- Use icons + color + text labels
- Respect reduced motion preferences:
  ```css
  @media (prefers-reduced-motion: reduce) {
    .replacement-highlight {
      animation: none;
      transition: none;
    }
  }
  ```

---

## 11. Comprehensive Implementation Recommendations

### Tiered Feedback System

**Level 1: Micro-feedback (Always Present)**
- Instant visual change
- 200-300ms highlight flash
- Color coded by type
- No blocking UI

**Level 2: Contextual Info (As Needed)**
- Tooltip for 2-3 seconds showing what changed
- Position: 10-20px from replacement
- Auto-dismiss, non-blocking
- Example: "Changed 'their' to 'there'"

**Level 3: Explicit Confirmation (Errors Only)**
- Persistent notification for failures
- Manual dismiss required
- Clear next action
- Example: "Text changed - please try again"

### State Management

**Track Replacement History:**
```javascript
{
  replacements: [
    {
      timestamp: Date.now(),
      original: "their house",
      replacement: "there house",
      location: { start: 45, end: 56 },
      type: "grammar",
      undoable: true
    }
  ]
}
```

**Benefits:**
- Enable multi-level undo
- Provide replacement statistics
- Learn user preferences
- Detect repeated issues

---

## 12. Testing Recommendations

### User Testing Scenarios

1. **First-time user:** Does feedback clearly communicate what happened?
2. **Power user:** Can they work quickly without animation fatigue?
3. **Error recovery:** Can they understand and recover from failures?
4. **Multiple matches:** Do they know which instance was changed?
5. **Batch operations:** Are they confident about scope of changes?

### Metrics to Track
- Time to complete replacement action
- Undo frequency (high = unclear feedback)
- Error message dismissal speed (slow = confusing)
- User abandonment after errors
- Satisfaction with visual feedback

### A/B Testing Ideas
- Animation duration (200ms vs 500ms)
- Highlight color intensity
- Tooltip duration (2s vs 4s)
- Undo button prominence
- Batch confirmation vs auto-apply

---

## 13. Summary of Best Practices

### DO ✅
1. **Provide immediate feedback** (< 100ms) for user-triggered actions
2. **Use subtle animations** (200-500ms) that don't disrupt reading
3. **Position feedback near changed text**, not in periphery
4. **Differentiate between small fixes and major rewrites**
5. **Always offer undo** with clear scope
6. **Be specific in error messages** and offer recovery
7. **Preserve user's text casing** intelligently
8. **Handle selection-based replacements** with high confidence
9. **Reduce animation frequency** for repeated actions
10. **Support keyboard navigation and screen readers**

### DON'T ❌
1. **Don't use peripheral notifications** for content changes
2. **Don't create animations > 1 second** for routine operations
3. **Don't shift content position** during reading
4. **Don't apply ambiguous replacements** without confirmation
5. **Don't rely solely on color** for meaning
6. **Don't use modal dialogs** for common errors
7. **Don't force users to watch** repeated animations
8. **Don't hide undo options** for significant changes
9. **Don't use vague error messages** like "Something went wrong"
10. **Don't ignore accessibility requirements**

---

## 14. Implementation Checklist

### Minimum Viable Feedback
- [ ] Instant replacement (< 100ms)
- [ ] 300ms highlight flash at replacement location
- [ ] Color coding by change type
- [ ] Undo button visible for 5 seconds
- [ ] Error message for failed replacements

### Enhanced Experience
- [ ] Tooltip showing what changed (2-3s)
- [ ] Smart case preservation
- [ ] Selection-based disambiguation
- [ ] Proximity-based matching for cursor position
- [ ] Keyboard shortcuts (Ctrl+Z integration)
- [ ] Screen reader announcements
- [ ] Reduced motion support

### Advanced Features
- [ ] Batch operation previews
- [ ] Multi-level undo with history
- [ ] User preference learning
- [ ] Animated diff for sentence rewrites
- [ ] Statistics dashboard
- [ ] A/B testing framework for feedback variants

---

## 15. References and Sources

**Nielsen Norman Group Research:**
- Animation for Attention and Comprehension (Aurora Harley, 2014)
  - 0.1s response time for direct manipulation
  - Peripheral motion triggers attention shift
  - Faster animations for user-focused elements
  
- Confirmation Dialogs Can Prevent User Errors (Jakob Nielsen, 2018)
  - Be specific, avoid generic "Are you sure?"
  - Non-standard actions for dangerous operations
  - Always provide undo as alternative to confirmation

**UX Principles Applied:**
- **Heuristic #1:** Visibility of system status (show what changed)
- **Heuristic #3:** User control and freedom (undo support)
- **Heuristic #5:** Error prevention (confirm ambiguous actions)
- **Heuristic #9:** Help users recover from errors (clear messages)

**Web Standards:**
- WCAG 2.1 AA compliance for visual feedback
- ARIA live regions for screen reader announcements
- Reduced motion media queries

---

## 16. Next Steps for Implementation

### Phase 1: Core Feedback (Week 1)
1. Implement instant replacement with highlight flash
2. Add basic undo button (5s timeout)
3. Position tooltips near changed text
4. Color code by change type

### Phase 2: Smart Behaviors (Week 2)
1. Selection-based replacement logic
2. Case preservation algorithm
3. Multiple match disambiguation
4. Error handling with recovery options

### Phase 3: Polish & Accessibility (Week 3)
1. Screen reader announcements
2. Keyboard navigation
3. Reduced motion support
4. Animation timing refinements based on testing

### Phase 4: Advanced Features (Week 4+)
1. Batch operation previews
2. Replacement history tracking
3. User preference learning
4. Performance optimization

---

**Document Version:** 1.0  
**Last Updated:** February 2, 2026  
**Status:** Ready for implementation review
