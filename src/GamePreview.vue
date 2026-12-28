<script setup lang="ts">
import Artwork from './Artwork.vue'
const props = defineProps<{ game: { id: string; genre: string; preview?: string } }>()
const base = import.meta.env.BASE_URL + 'games/'
</script>
<template>
  <img
    v-if="props.game.id.startsWith('puzzle-')"
    class="puzzle-preview"
    loading="lazy"
    alt=""
    :src="base + 'tatham/' + props.game.id.slice(7) + '-web.png'"
  />
  <img
    v-else-if="props.game.genre === 'Cards'"
    class="puzzle-preview"
    loading="lazy"
    alt=""
    :src="base + 'solitairey/layouts/mini/' + props.game.preview + '.png'"
  />
  <Artwork v-else :scene="props.game.id" />
</template>
