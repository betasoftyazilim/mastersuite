# Vue & Angular Frontend Coding Module

Load `rules/code/vue.md` for Vue 3 projects or `rules/code/angular.md` for Angular projects (`get_domain_guidance`).

## Key Workflow
- **Vue 3:** `<script setup lang="ts">`, typed `defineProps`/`defineEmits`, Pinia + `storeToRefs`, zero `v-if`+`v-for` collisions, verify with `vue-tsc --noEmit`.
- **Angular:** Standalone components, `ChangeDetectionStrategy.OnPush`, Signals + `takeUntilDestroyed()`, modern `@if`/`@for (track)`, verify with `ng build`.
