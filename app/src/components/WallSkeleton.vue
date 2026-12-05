<template>
  <div role="status" aria-label="Chargement en cours" class="skeleton-list">
    <div v-for="n in count" :key="n" class="placeholder" :class="[variant, { 'with-cover': variant === 'post' && n % 2 === 1 }]" aria-hidden="true">
      <div v-if="variant === 'post' && n % 2 === 1" class="hero">
        <i class="bone mood"></i>
        <div class="caption"><i class="bone date"></i><i class="bone title"></i><i class="bone title short"></i></div>
      </div>
      <div class="byline">
        <i class="bone avatar"></i>
        <div class="identity">
          <i v-if="variant !== 'post' || n % 2 === 0" class="bone heading"></i>
          <i class="bone author"></i>
          <i v-if="variant === 'compact'" class="bone meta"></i>
        </div>
        <i v-if="variant !== 'form'" class="bone more"></i>
      </div>
      <div v-if="variant === 'form'" class="form-body">
        <i class="bone field"></i><i class="bone field textarea"></i><i class="bone field"></i><i class="bone submit"></i>
      </div>
      <div v-else-if="variant !== 'compact'" class="body">
        <div v-if="variant === 'detail'" class="detail-cover bone"></div>
        <div class="text-lines"><i class="bone"></i><i class="bone"></i><i class="bone short"></i></div>
        <div class="tags"><i class="bone"></i><i class="bone"></i></div>
        <div v-if="!previewOnly" class="actions"><i class="bone"></i><i class="bone"></i><i class="bone save"></i></div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ count?: number; variant?: 'post' | 'detail' | 'compact' | 'form'; previewOnly?: boolean }>(), { count: 1, variant: 'post' });
</script>

<style scoped>
.placeholder { position: relative; margin: 0 0 16px; border: var(--mw-card-border); border-radius: 26px; background: var(--mw-surface); overflow: hidden; isolation: isolate; }
.post:not(.with-cover) { background: var(--mw-primary-soft); }
.bone { display: block; background: var(--mw-surface-muted); border-radius: 6px; }
.hero { position: relative; aspect-ratio: 4 / 3; background: linear-gradient(150deg, var(--mw-surface-muted), var(--mw-primary-soft)); }
.hero .bone { background: color-mix(in srgb, var(--mw-surface) 70%, transparent); }
.mood { position: absolute; top: 14px; left: 16px; width: 64px; height: 25px; border-radius: 20px; }
.caption { position: absolute; bottom: 20px; left: 20px; right: 20px; display: grid; gap: 9px; }
.date { width: 72px; height: 9px; }
.title { width: 90%; height: clamp(22px, 6vw, 32px); }
.title.short { width: 58%; }
.byline { display: flex; align-items: center; gap: 10px; padding: 16px 18px 12px; }
.avatar { width: 38px; height: 38px; flex-shrink: 0; border-radius: 50%; }
.identity { flex: 1; min-width: 0; display: grid; gap: 8px; }
.heading { height: 20px; width: 78%; }
.author { width: 38%; min-width: 60px; height: 12px; }
.meta { width: 60%; height: 9px; }
.more { width: 18px; height: 5px; border-radius: 3px; }
.body { padding: 0 18px 16px; }
.text-lines { display: grid; gap: 9px; padding: 6px 0 12px; }
.text-lines .bone { height: 12px; }
.text-lines .short { width: 68%; }
.tags { display: flex; gap: 7px; padding: 4px 0; }
.tags .bone { width: 55px; height: 26px; border-radius: 10px; }
.tags .bone:last-child { width: 73px; }
.actions { display: flex; align-items: center; gap: 18px; margin-top: 14px; }
.actions .bone { width: 36px; height: 18px; }
.actions .save { width: 15px; height: 21px; margin-left: auto; }
.detail-cover { aspect-ratio: 4 / 3; margin: 4px 0 12px; border-radius: 14px; }
.compact .byline { padding: 16px 18px; }
.form-body { display: grid; gap: 16px; padding: 6px 18px 18px; }
.field { height: 48px; border-radius: 12px; }
.field.textarea { height: 100px; }
.submit { height: 44px; border-radius: 14px; }
@media (prefers-reduced-motion: no-preference) {
  .placeholder::after { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none; background: linear-gradient(100deg, transparent 25%, color-mix(in srgb, var(--mw-surface) 40%, transparent) 50%, transparent 75%); transform: translateX(-100%); animation: shimmer 1.7s ease-in-out infinite; }
  @keyframes shimmer { to { transform: translateX(100%); } }
}
</style>
