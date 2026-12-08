# VUE RULES

## VUE 3 COMPOSITION API & ARCHITECTURE INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Composition API & `<script setup>`:** Prefer `<script setup lang="ts">` with typed `defineProps<T>()` and `defineEmits<T>()`.
2. **Reactivity Hygiene:** Use `ref` for primitives and `computed` for derived state; never destructure reactive objects without `storeToRefs` or `toRefs`.
3. **State Management:** Keep local state in components, shared feature logic in `use*` composables, and cross-app state in modular Pinia stores.
4. **Template Safety & Performance:** Always pair `v-for` with a unique `:key`; never combine `v-if` and `v-for` on the same element; forbid `v-html` on untrusted strings.
5. **Scoped Styling & Accessibility:** Keep styles scoped or tokenized, avoid inline `style` attributes, and use semantic HTML landmarks.
6. **Lifecycle Cleanup:** Clean up timers, listeners, and watchers in `onUnmounted` or `onWatcherCleanup`.
7. **Verification:** Verify with `vue-tsc --noEmit` and unit/component tests on changed components.
