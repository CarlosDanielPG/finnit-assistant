import * as React from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

import { useKeyboardHeight } from '../../lib/use-keyboard-height';
import { cn } from '../../lib/utils';
import { TwPressable, TwScrollView, TwView } from '../../lib/tw';
import { Icon } from './icon';
import { Text } from './text';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  closeLabel?: string;
  /** Content area classes (padding is already there). */
  className?: string;
  /**
   * Pinned under the content (e.g. the save button): with the keyboard up
   * it sits right above it, while the content scrolls.
   */
  footer?: React.ReactNode;
  /**
   * Always the same height, whatever the content (lists that change while
   * searching): give the scrolling content `flex: 1`. The keyboard takes
   * room from the content, so the sheet's top doesn't move.
   */
  fixedHeight?: boolean;
  children: React.ReactNode;
}

/** Dragged this far down, or let go this fast (px/ms), the sheet closes. */
const CLOSE_DISTANCE = 100;
const CLOSE_SPEED = 0.8;

/**
 * Dragging the handle or the title moves the sheet down and closes it. A
 * sheet that refuses to close (e.g. it is saving) springs back.
 */
function useDragToClose(open: boolean, onOpenChange: (open: boolean) => void) {
  const offset = useSharedValue(0);
  const latest = React.useRef({ open, onOpenChange });
  React.useEffect(() => {
    latest.current = { open, onOpenChange };
  });
  React.useEffect(() => {
    if (open) offset.set(0);
  }, [open, offset]);

  const [responder] = React.useState(() => {
    const back = () => offset.set(withSpring(0, { damping: 30, stiffness: 300 }));
    return PanResponder.create({
      // Only a drag down is ours: a tap still reaches the ×.
      onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 8 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => offset.set(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy < CLOSE_DISTANCE && !(dy > 20 && vy > CLOSE_SPEED)) return back();
        // From here the Modal's own slide takes it down.
        latest.current.onOpenChange(false);
        setTimeout(() => {
          if (latest.current.open) back();
        }, 100);
      },
      onPanResponderTerminate: back,
      onPanResponderTerminationRequest: () => false,
    });
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  return { handlers: responder.panHandlers, style };
}

/**
 * A bottom sheet (the web's Sheet side="bottom" / small-screen dialogs):
 * slides up over a dim backdrop; a tap outside, the × or dragging its
 * handle or title down closes it. Opaque
 * (`bg-popover`), also in Glass. With the keyboard up the sheet reaches
 * under it (no backdrop showing there), the `footer` sits right above it
 * and the content shrinks (give a scrolling content `flexShrink: 1`).
 */
function Sheet({ open, onOpenChange, title, description, closeLabel = 'Close', className, footer, fixedHeight, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const drag = useDragToClose(open, onOpenChange);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => onOpenChange(false)}>
      <View style={styles.fill}>
        <Pressable
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          accessibilityLabel={closeLabel}
          onPress={() => onOpenChange(false)}
        />
        <Animated.View style={[styles.end, drag.style]} pointerEvents="box-none">
          <TwView
            accessibilityViewIsModal
            className="rounded-t-[28px] bg-popover"
            style={{
              ...(fixedHeight ? { height: windowHeight * 0.85 } : { maxHeight: windowHeight * 0.9 }),
              // The keyboard covers this part, so the sheet's color (not the
              // backdrop) shows behind it.
              paddingBottom: keyboard > 0 ? keyboard + 12 : Math.max(16, insets.bottom),
            }}
          >
            <View {...drag.handlers} collapsable={false}>
              <TwView className="items-center pb-1 pt-2.5">
                <TwView className="h-[5px] w-10 rounded-full bg-outline" />
              </TwView>
              {title ? (
                <TwView className="flex-row items-start gap-3 px-5 pb-2 pt-2">
                  <TwView className="min-w-0 flex-1">
                    <Text accessibilityRole="header" weight="bold" className="text-lg text-popover-foreground">
                      {title}
                    </Text>
                    {description ? <Text className="text-sm text-on-surface-variant">{description}</Text> : null}
                  </TwView>
                  <TwPressable
                    accessibilityRole="button"
                    accessibilityLabel={closeLabel}
                    onPress={() => onOpenChange(false)}
                    className="-mr-2 -mt-1 size-11 items-center justify-center rounded-full active:bg-accent"
                  >
                    <Icon icon={X} size={20} color="--on-surface-variant" />
                  </TwPressable>
                </TwView>
              ) : null}
            </View>
            <TwView className={cn('px-5 pt-2', className)} style={fixedHeight ? styles.fill : styles.shrink}>
              {children}
            </TwView>
            {footer ? <TwView className="px-5 pt-3">{footer}</TwView> : null}
          </TwView>
        </Animated.View>
      </View>
    </Modal>
  );
}

interface SheetBodyProps {
  /** Tallest the body gets before it scrolls (the sheet also stops at 90% of the screen). */
  maxHeight?: number;
  /** Classes of the scrolling content (default: `gap-4`). */
  contentClassName?: string;
  /** The ScrollView, to scroll to a field (e.g. one that needs an answer). */
  scrollRef?: React.Ref<ScrollViewInstance>;
  children: React.ReactNode;
}

/**
 * The scrolling part of a Sheet (the web's DialogBody): only it scrolls,
 * while the title, the × and the `footer` stay put. Ends with room to
 * spare, so the last field never sits against the footer.
 */
function SheetBody({ maxHeight = 560, contentClassName = 'gap-4', scrollRef, children }: SheetBodyProps) {
  return (
    <TwScrollView
      ref={scrollRef}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      style={{ maxHeight, flexShrink: 1 }}
      contentContainerClassName={cn('pb-6', contentClassName)}
    >
      {children}
    </TwScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.4)' },
  end: { flex: 1, justifyContent: 'flex-end' },
  shrink: { flexShrink: 1 },
});

export { Sheet, SheetBody, type SheetBodyProps, type SheetProps };
