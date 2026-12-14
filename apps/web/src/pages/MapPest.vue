<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import MapPest from '@/components/MapPest.vue';

const { locale } = useI18n();
const router = useRouter();

const taxa = computed(() => {
  const name = router.currentRoute.value.name;
  if (name === 'map-velutina' || name === 'map-velutina-public') {
    return 'velutina';
  } else if (name === 'map-aethina-tumida') {
    return 'aethina_tumida';
  }
  return 'velutina';
});

const identifyDocument = computed(() => {
  if (taxa.value === 'aethina_tumida') {
    if (locale.value === 'de') {
      return '/documents/aethina_tumida_de.pdf';
    }
    return '/documents/aethina_tumida_en.pdf';
  }
  /** Vespa velutina is default identify documents */
  if (locale.value === 'de') {
    return '/documents/vespa_velutina_de.pdf';
  } else if (locale.value === 'fr') {
    return '/documents/vespa_velutina_fr.pdf';
  } else if (locale.value === 'it') {
    return '/documents/vespa_velutina_it.pdf';
  }
  return '/documents/vespa_velutina_en.pdf';
});

const activeTab = ref('map');
</script>

<template>
  <div class="row justify-center">
    <div class="col-12">
      <q-tabs
        v-model="activeTab"
        dense
        active-color="secondary"
        indicator-color="secondary"
        align="justify"
        narrow-indicator
        no-caps
        outside-arrows
      >
        <q-tab name="map" :label="$t('observation', 2)" />
        <q-tab
          name="identification"
          data-cy="tab-identification"
          :label="$t('identification')"
        />
      </q-tabs>
      <q-separator />
      <q-tab-panels v-model="activeTab" animated>
        <q-tab-panel name="map">
          <div class="map">
            <MapPest />
          </div>
        </q-tab-panel>
        <q-tab-panel name="identification">
          <!-- Chrome on Android cannot show a PDF in an iframe. Mobile
          browsers open the PDF in a new tab with their own viewer. -->
          <div v-if="$q.platform.is.mobile" class="row justify-center">
            <q-btn
              data-cy="pest-identification-open"
              color="secondary"
              icon="fas fa-file-pdf"
              :label="$t('openPdf')"
              :href="identifyDocument"
              target="_blank"
              rel="noopener"
              no-caps
            />
          </div>
          <iframe
            v-else
            data-cy="pest-identification-document"
            :src="identifyDocument"
            style="width: 100%; height: 800px"
          />
        </q-tab-panel>
      </q-tab-panels>
    </div>
  </div>
</template>

<style>
.map {
  height: 85vh;
}
</style>
