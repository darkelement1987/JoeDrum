import {
  FirmwareConfig,
  KitPreset,
  TRACK_IDS,
  VARIATION_KEYS,
} from '../types/synth';

export interface GeneratedFirmwareFile {
  path: string;
  language: 'c' | 'make' | 'markdown' | 'shell' | 'batch' | 'powershell';
  description: string;
  content: string;
}

export const DEFAULT_FIRMWARE_CONFIG: FirmwareConfig = {
  deviceName: 'FM1-TR6S',
  firmwareVersion: '1.0.0',
  sampleRate: 44100,
  blockSize: 128,
  defaultBpm: 124,
  midiChannel: 10,
  keyLayout: 'tr-rec-16',
  enableChokeGroup: true,
  enableMotionRec: true,
  enableSubSteps: true,
  enableProbability: true,
  softClipMaster: true,
  oledTheme: 'amber-dark',
};

function sanitizeCString(val: string): string {
  return val.replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 24) || 'FM1-TR6S';
}

function buildPresetsHeader(preset: KitPreset): string {
  const trackStructs = preset.tracks
    .map((t) => {
      const engineEnum =
        t.engine === 'tr-606'
          ? 'ENGINE_TR606'
          : t.engine === 'tr-808'
          ? 'ENGINE_TR808'
          : t.engine === 'tr-909'
          ? 'ENGINE_TR909'
          : 'ENGINE_FM6S';
      return `    { "${t.shortLabel}", ${t.midiNote}U, ${engineEnum}, ${Math.round(t.tune)}U, ${Math.round(t.decay)}U, ${Math.round(t.color)}U, ${Math.round(t.drive)}U, ${Math.round(t.level)}U, ${Math.round(t.pan)}, ${Math.round(t.reverbSend)}U, ${Math.round(t.delaySend)}U, ${Math.round(t.pitchEnvAmt)}U, ${Math.round(t.opRatio)}U, ${Math.round(t.opFeedback)}U, ${t.lastStep}U }`;
    })
    .join(',\n');

  const variationRows = VARIATION_KEYS.map((vk) => {
    const v = preset.variations[vk];
    const lines = TRACK_IDS.map((tid) => {
      const mask = v.steps[tid].reduce((acc, s, i) => (s.active ? acc | (1 << i) : acc), 0);
      const fillMask = v.fillSteps[tid].reduce((acc, s, i) => (s.active ? acc | (1 << i) : acc), 0);
      const subs = v.steps[tid].map((s) => s.subSteps).join(', ');
      const probs = v.steps[tid].map((s) => Math.round(s.probability)).join(', ');
      return `        /* ${tid} */ { 0x${mask.toString(16).padStart(4, '0')}U, 0x${fillMask.toString(16).padStart(4, '0')}U, { ${subs} }, { ${probs} } }`;
    }).join(',\n');
    const accentMask = v.accentSteps.reduce((acc, a, i) => (a ? acc | (1 << i) : acc), 0);
    return `    /* Variation ${vk} */ {\n        {\n${lines}\n        },\n        0x${accentMask.toString(16).padStart(4, '0')}U\n    }`;
  }).join(',\n');

  return `/**
 * @file    tr6s_presets.h
 * @brief   Automatisch geëxporteerde kit & patronen vanuit FM-1 TR-6S Studio
 * @preset  ${sanitizeCString(preset.name)} (${Math.round(preset.bpm)} BPM, Swing ${Math.round(preset.swing)}%)
 */
#ifndef TR6S_PRESETS_H
#define TR6S_PRESETS_H

#include "tr6s_config.h"
#include "tr6s_fm_engine.h"
#include "tr6s_sequencer.h"

typedef struct {
    const char *label;
    uint8_t midi_note;
    tr6s_engine_e engine;
    uint8_t tune;
    uint8_t decay;
    uint8_t color;
    uint8_t drive;
    uint8_t level;
    int8_t  pan;
    uint8_t reverb_send;
    uint8_t delay_send;
    uint8_t pitch_env;
    uint8_t op_ratio;
    uint8_t op_feedback;
    uint8_t last_step;
} tr6s_track_preset_t;

typedef struct {
    uint16_t step_mask;
    uint16_t fill_mask;
    uint8_t  substeps[TR6S_STEPS];
    uint8_t  probability[TR6S_STEPS];
} tr6s_track_pat_preset_t;

typedef struct {
    tr6s_track_pat_preset_t tracks[TR6S_TRACKS];
    uint16_t accent_mask;
} tr6s_variation_preset_t;

static const uint16_t DEFAULT_PRESET_BPM   = ${Math.round(preset.bpm)}U;
static const uint8_t  DEFAULT_PRESET_SWING = ${Math.round(preset.swing)}U;

static const tr6s_track_preset_t DEFAULT_KIT_TRACKS[TR6S_TRACKS] = {
${trackStructs}
};

static const tr6s_variation_preset_t DEFAULT_VARIATIONS[TR6S_VARIATIONS] = {
${variationRows}
};

#endif /* TR6S_PRESETS_H */
`;
}

export function generateFirmwareFiles(
  config: FirmwareConfig,
  activePreset: KitPreset
): GeneratedFirmwareFile[] {
  const safeName = sanitizeCString(config.deviceName);
  const themeMacro =
    config.oledTheme === 'amber-dark'
      ? 'UI_THEME_TR6S_AMBER'
      : config.oledTheme === 'phosphor-fm1'
      ? 'UI_THEME_FM1_PHOSPHOR'
      : 'UI_THEME_MONO_GREEN';
  const layoutMacro =
    config.keyLayout === 'tr-rec-16'
      ? 'KEY_LAYOUT_TR_REC_16'
      : config.keyLayout === 'chromatic-pads'
      ? 'KEY_LAYOUT_CHROMATIC_PADS'
      : 'KEY_LAYOUT_SPLIT_PERF';

  const configH = `/**
 * @file    tr6s_config.h
 * @brief   Hardware- en firmwareconfiguratie voor M-VAVE FM-1 (JieLi AC7911B / pi32v2)
 *          TR-6S geïnspireerde 6-track FM drum- & step-sequencer.
 * @target  m-vave/fm1_open SDK (CS4344 I2S DAC, 240x240 TFT, 4 encoders, 27 keys)
 */
#ifndef TR6S_CONFIG_H
#define TR6S_CONFIG_H

#include <stdint.h>
#include <stdbool.h>

#define FM1_TR6S_DEVICE_NAME    "${safeName}"
#define FM1_TR6S_VERSION        "${sanitizeCString(config.firmwareVersion)}"

/* Audio pipeline (CS4344 I2S DAC @ AC7911B) */
#define TR6S_SAMPLE_RATE        ${config.sampleRate}U
#define TR6S_BLOCK_SIZE         ${config.blockSize}U
#define TR6S_INV_SAMPLE_RATE    (1.0f / (float)TR6S_SAMPLE_RATE)

/* Sequencer capaciteit (identiek aan TR-6S workflow) */
#define TR6S_TRACKS             6U      /* BD, SD, LT, HC, CH, OH */
#define TR6S_STEPS              16U
#define TR6S_VARIATIONS         8U      /* A..H */
#define TR6S_DEFAULT_BPM        ${config.defaultBpm}U
#define TR6S_MIN_BPM            40U
#define TR6S_MAX_BPM            240U

/* MIDI configuratie (USB-C MIDI + 3.5mm TRS MIDI IN + BLE MIDI) */
#define TR6S_MIDI_CHANNEL       ${config.midiChannel}U   /* 10 = GM Drums */
#define MIDI_NOTE_BD            36U
#define MIDI_NOTE_SD            38U
#define MIDI_NOTE_LT            41U
#define MIDI_NOTE_HC            39U
#define MIDI_NOTE_CH            42U
#define MIDI_NOTE_OH            46U

/* Feature toggles */
#define TR6S_ENABLE_CHOKE_GROUP ${config.enableChokeGroup ? 1 : 0}
#define TR6S_ENABLE_MOTION_REC  ${config.enableMotionRec ? 1 : 0}
#define TR6S_ENABLE_SUBSTEPS    ${config.enableSubSteps ? 1 : 0}
#define TR6S_ENABLE_PROBABILITY ${config.enableProbability ? 1 : 0}
#define TR6S_SOFT_CLIP_MASTER   ${config.softClipMaster ? 1 : 0}

/* 27-key silicone keyboard mapping */
#define KEY_LAYOUT_TR_REC_16    0
#define KEY_LAYOUT_CHROMATIC_PADS 1
#define KEY_LAYOUT_SPLIT_PERF   2
#define TR6S_KEY_LAYOUT         ${layoutMacro}

/* 240x240 TFT Display thema */
#define UI_THEME_TR6S_AMBER     0
#define UI_THEME_FM1_PHOSPHOR   1
#define UI_THEME_MONO_GREEN     2
#define TR6S_UI_THEME           ${themeMacro}

/* M-VAVE FM-1 Linkerpaneel knoppen (OCT- / OCT+) + 2x6 Rechtermatrix */
typedef enum {
    /* Rij 1 (boven) */
    BTN_FX = 0,
    BTN_SEL,
    BTN_ENV,
    BTN_LFO,
    BTN_EDIT,
    BTN_GLO,
    /* Rij 2 (onder) */
    BTN_HOME,
    BTN_SAVE,
    BTN_ARP,
    BTN_SEQ,
    BTN_PLAY,
    BTN_REC,
    /* Linkerpaneel */
    BTN_OCT_MINUS,
    BTN_OCT_PLUS,
    BTN_COUNT
} fm1_button_e;

/* 4 horizontale encoders op het rechterpaneel (KNOB 1..4) */
typedef enum {
    ENC_K1 = 0,   /* KNOB 1: Tune / Param 1 */
    ENC_K2,       /* KNOB 2: Decay / Param 2 */
    ENC_K3,       /* KNOB 3: Color (FM) / Param 3 */
    ENC_K4,       /* KNOB 4: Drive / Param 4 */
    /* Linkerpaneel rotary controls */
    ENC_MASTER,   /* Volume */
    ENC_SELECT,   /* Track select (BD..OH) */
    ENC_PRESETS,  /* Kit preset select */
    ENC_ALGO,     /* Drum FM algorithm */
    ENC_COUNT
} fm1_encoder_e;

#endif /* TR6S_CONFIG_H */
`;

  const engineH = `/**
 * @file    tr6s_fm_engine.h
 * @brief   6-track 4-operator FM & TR-stijl drum synthesis engine
 */
#ifndef TR6S_FM_ENGINE_H
#define TR6S_FM_ENGINE_H

#include "tr6s_config.h"

typedef enum {
    TRACK_BD = 0,
    TRACK_SD,
    TRACK_LT,
    TRACK_HC,
    TRACK_CH,
    TRACK_OH
} tr6s_track_e;

typedef enum {
    ENGINE_TR606 = 0,
    ENGINE_TR808,
    ENGINE_TR909,
    ENGINE_FM6S
} tr6s_engine_e;

typedef struct {
    bool     has_tune;
    bool     has_decay;
    bool     has_color;
    bool     has_drive;
    uint8_t  tune;
    uint8_t  decay;
    uint8_t  color;
    uint8_t  drive;
} tr6s_motion_lock_t;

typedef struct {
    tr6s_engine_e engine;
    uint8_t tune;         /* 0..100 */
    uint8_t decay;        /* 0..100 */
    uint8_t color;        /* 0..100 FM index / filter */
    uint8_t drive;        /* 0..100 attack / saturation */
    uint8_t level;        /* 0..100 */
    int8_t  pan;          /* -50..+50 */
    uint8_t reverb_send;  /* 0..100 */
    uint8_t delay_send;   /* 0..100 */
    uint8_t pitch_env;    /* 0..100 */
    uint8_t op_ratio;     /* 0..100 */
    uint8_t op_feedback;  /* 0..100 */
    uint8_t lfo_rate;     /* 0..100 */
    uint8_t lfo_depth;    /* 0..100 */
    uint8_t lfo_target;   /* 0=tune, 1=color, 2=decay */
    bool    muted;
    bool    solo;
} tr6s_track_params_t;

typedef struct {
    uint8_t drive;          /* 0..100 */
    uint8_t reverb_mix;     /* 0..100 */
    uint8_t delay_mix;      /* 0..100 */
    uint8_t delay_feedback; /* 0..100 */
    int8_t  dj_filter;      /* -50 (LPF) .. 0 (open) .. +50 (HPF) */
    uint8_t master_volume;  /* 0..100 */
} tr6s_fx_params_t;

typedef struct {
    bool  active;
    float phase_c;
    float phase_m;
    float phase_hat[6];
    float env_amp;
    float env_body;
    float env_pitch;
    float env_mod;
    float env_click;
    float decay_coeff;
    float body_coeff;
    float pitch_coeff;
    float mod_coeff;
    float click_coeff;
    float base_freq;
    float body_freq2;
    float mod_ratio;
    float mod_depth;
    float snappy_mix;
    float noise_mix;
    float drive_amt;
    float vel_gain;
    float pan_l;
    float pan_r;
    float prev_m;
    float clap_timer;
    /* Lightweight SVF (bandpass/highpass) state per voice */
    float svf_lp;
    float svf_bp;
    float svf_f;
    float svf_q;
    tr6s_engine_e engine;
    uint32_t rng_state;
} tr6s_voice_t;

typedef struct {
    tr6s_track_params_t tracks[TR6S_TRACKS];
    tr6s_fx_params_t    fx;
    tr6s_voice_t        voices[TR6S_TRACKS];
    float               scope_buf[128];
    uint8_t             scope_idx;
    /* Stereo feedback delay & compact comb reverb (AC7911B SRAM) */
    float               delay_buf[16384];
    uint16_t            delay_ptr;
    float               rev_buf[4096];
    uint16_t            rev_ptr;
    float               lfo_clock_sec;
    float               lpf_state_l;
    float               lpf_state_r;
} tr6s_engine_t;

void tr6s_engine_init(tr6s_engine_t *eng);
void tr6s_engine_trigger(tr6s_engine_t *eng, uint8_t track_idx, float velocity,
                         bool accent, const tr6s_motion_lock_t *motion);
void tr6s_engine_render_block(tr6s_engine_t *eng, int16_t *out_interleaved,
                              uint16_t frames);

#endif /* TR6S_FM_ENGINE_H */
`;

  const engineC = `/**
 * @file    tr6s_fm_engine.c
 * @brief   Geoptimaliseerde 4-operator FM & TR-stijl drum DSP voor JieLi AC7911B FPU.
 *          Geschikt voor directe koppeling aan het I2S DMA-callback in m-vave/fm1_open.
 */
#include "tr6s_fm_engine.h"
#include "tr6s_presets.h"
#include <math.h>
#include <string.h>

#ifndef M_PI
#define M_PI 3.14159265358979323846f
#endif

static const float TWO_PI = 6.283185307179586f;
/* Exacte Roland TR-808 / TR-606 6-oscillator Schmitt-trigger frequenties (Hz) */
static const float TR808_HAT_FREQS[6] = { 205.3f, 304.4f, 369.6f, 522.7f, 540.0f, 800.0f };
/* Heldere metallische frequentiebank voor TR-909 / FM-6S hi-hats */
static const float TR909_HAT_FREQS[6] = { 296.0f, 412.0f, 518.0f, 698.0f, 742.0f, 1086.0f };

static inline float tri_wave(float ph) {
    float norm = ph * 0.15915494f;
    return norm < 0.5f ? (4.0f * norm - 1.0f) : (3.0f - 4.0f * norm);
}

static inline float fast_noise(uint32_t *state) {
    uint32_t x = *state;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    return ((float)(x & 0xFFFFU) / 32768.0f) - 1.0f;
}

static inline float soft_clip(float x) {
    if (x > 1.5f) return 1.0f;
    if (x < -1.5f) return -1.0f;
    return x - (x * x * x) * 0.148148f;
}

static inline float env_coeff_from_sec(float seconds) {
    if (seconds < 0.005f) seconds = 0.005f;
    return expf(-6.9f / (seconds * (float)TR6S_SAMPLE_RATE));
}

void tr6s_engine_init(tr6s_engine_t *eng) {
    memset(eng, 0, sizeof(*eng));

    for (uint8_t i = 0; i < TR6S_TRACKS; i++) {
        const tr6s_track_preset_t *p = &DEFAULT_KIT_TRACKS[i];
        tr6s_track_params_t *t = &eng->tracks[i];
        t->engine      = p->engine;
        t->tune        = p->tune;
        t->decay       = p->decay;
        t->color       = p->color;
        t->drive       = p->drive;
        t->level       = p->level;
        t->pan         = p->pan;
        t->reverb_send = p->reverb_send;
        t->delay_send  = p->delay_send;
        t->pitch_env   = p->pitch_env;
        t->op_ratio    = p->op_ratio;
        t->op_feedback = p->op_feedback;
        t->muted       = false;
        t->solo        = false;
        eng->voices[i].rng_state = 0x13572468U + (i * 0x9E37U);
    }

    eng->fx.drive          = ${Math.round(activePreset.fx.drive)}U;
    eng->fx.reverb_mix     = ${Math.round(activePreset.fx.reverbMix)}U;
    eng->fx.delay_mix      = ${Math.round(activePreset.fx.delayMix)}U;
    eng->fx.delay_feedback = ${Math.round(activePreset.fx.delayFeedback)}U;
    eng->fx.dj_filter      = ${Math.round(activePreset.fx.filterCutoff)};
    eng->fx.master_volume  = ${Math.round(activePreset.fx.masterVolume)}U;
}

void tr6s_engine_trigger(tr6s_engine_t *eng, uint8_t idx, float velocity,
                         bool accent, const tr6s_motion_lock_t *motion) {
    if (idx >= TR6S_TRACKS) return;
    tr6s_track_params_t *t = &eng->tracks[idx];
    if (t->muted) return;

#if TR6S_ENABLE_CHOKE_GROUP
    /* Classic TR-6S / 808 Closed Hat chokes Open Hat */
    if (idx == TRACK_CH && eng->voices[TRACK_OH].active) {
        eng->voices[TRACK_OH].decay_coeff = env_coeff_from_sec(0.018f);
    }
#endif

    int16_t tune  = (motion && motion->has_tune)  ? motion->tune  : t->tune;
    int16_t decay = (motion && motion->has_decay) ? motion->decay : t->decay;
    int16_t color = (motion && motion->has_color) ? motion->color : t->color;
    uint8_t drive = (motion && motion->has_drive) ? motion->drive : t->drive;

    /* Per-track sine LFO (identiek aan browser Web Audio engine) */
    if (t->lfo_depth > 0U) {
        float hz = 0.25f + (float)t->lfo_rate * 0.1175f;
        float mod = sinf(eng->lfo_clock_sec * TWO_PI * hz) * ((float)t->lfo_depth * 0.45f);
        if (t->lfo_target == 0U) tune  = (int16_t)((float)tune  + mod);
        else if (t->lfo_target == 1U) color = (int16_t)((float)color + mod);
        else decay = (int16_t)((float)decay + mod);
        if (tune < 0) tune = 0;
        if (tune > 100) tune = 100;
        if (color < 0) color = 0;
        if (color > 100) color = 100;
        if (decay < 0) decay = 0;
        if (decay > 100) decay = 100;
    }

    tr6s_voice_t *v = &eng->voices[idx];
    v->active      = true;
    v->engine      = t->engine;
    v->phase_c     = 0.0f;
    v->phase_m     = 0.0f;
    v->prev_m      = 0.0f;
    v->env_amp     = 1.0f;
    v->env_body    = 1.0f;
    v->env_pitch   = 1.0f;
    v->env_mod     = 1.0f;
    v->env_click   = 1.0f;
    v->svf_lp      = 0.0f;
    v->svf_bp      = 0.0f;
    v->svf_f       = 0.45f;
    v->svf_q       = 0.7f;
    v->snappy_mix  = (float)color * 0.01f;
    v->drive_amt   = 1.0f + ((float)drive * 0.022f);
    v->vel_gain    = velocity * ((float)t->level * 0.01f) * (accent ? 1.24f : 1.0f);

    float pan = ((float)t->pan + 50.0f) * 0.01f;
    v->pan_l = cosf(pan * 1.5707963f);
    v->pan_r = sinf(pan * 1.5707963f);

    float tune_mult = 0.72f + ((float)tune * 0.0062f);

    switch (idx) {
        case TRACK_BD:
            if (t->engine == ENGINE_TR808) {
                /* Klassieke TR-808 bridged-T booming sub kick */
                v->base_freq   = 38.0f + (float)tune * 0.34f;
                v->mod_depth   = 0.0f;
                v->decay_coeff = env_coeff_from_sec(0.28f + (float)decay * 0.0115f);
                v->pitch_coeff = env_coeff_from_sec(0.088f);
                v->click_coeff = env_coeff_from_sec(0.012f);
            } else if (t->engine == ENGINE_TR909) {
                /* Klassieke TR-909 punch kick + beater attack */
                v->base_freq   = 42.0f + (float)tune * 0.28f;
                v->mod_depth   = 0.0f;
                v->decay_coeff = env_coeff_from_sec(0.16f + (float)decay * 0.0052f);
                v->pitch_coeff = env_coeff_from_sec(0.055f);
                v->click_coeff = env_coeff_from_sec(0.016f);
            } else if (t->engine == ENGINE_TR606) {
                /* Droge, strakke TR-606 Drumatix kick */
                v->base_freq   = 48.0f + (float)tune * 0.28f;
                v->mod_depth   = 0.0f;
                v->decay_coeff = env_coeff_from_sec(0.10f + (float)decay * 0.0024f);
                v->pitch_coeff = env_coeff_from_sec(0.038f);
                v->click_coeff = env_coeff_from_sec(0.010f);
            } else {
                v->base_freq   = 36.0f + (float)tune * 0.44f;
                v->mod_ratio   = 1.5f + (float)t->op_ratio * 0.045f;
                v->mod_depth   = (float)color * 0.055f;
                v->decay_coeff = env_coeff_from_sec(0.14f + (float)decay * 0.0078f);
                v->pitch_coeff = env_coeff_from_sec(0.055f);
                v->mod_coeff   = env_coeff_from_sec(0.08f);
                v->click_coeff = env_coeff_from_sec(0.012f);
            }
            break;

        case TRACK_SD:
            if (t->engine == ENGINE_TR808) {
                v->base_freq   = 180.0f * tune_mult;
                v->body_freq2  = 330.0f * tune_mult;
                v->decay_coeff = env_coeff_from_sec(0.10f + (float)decay * 0.0034f);
                v->body_coeff  = env_coeff_from_sec(0.11f);
                v->svf_f       = 0.28f + (float)drive * 0.003f;
                v->svf_q       = 0.85f;
            } else if (t->engine == ENGINE_TR909) {
                v->base_freq   = 185.0f * tune_mult;
                v->body_freq2  = 334.0f * tune_mult;
                v->decay_coeff = env_coeff_from_sec(0.10f + (float)decay * 0.0036f);
                v->body_coeff  = env_coeff_from_sec(0.095f);
                v->svf_f       = 0.24f + (float)drive * 0.0035f;
                v->svf_q       = 0.72f;
            } else if (t->engine == ENGINE_TR606) {
                v->base_freq   = 188.0f * tune_mult;
                v->body_freq2  = 348.0f * tune_mult;
                v->decay_coeff = env_coeff_from_sec(0.065f + (float)decay * 0.0018f);
                v->body_coeff  = env_coeff_from_sec(0.068f);
                v->svf_f       = 0.36f;
                v->svf_q       = 0.9f;
            } else {
                v->base_freq   = 155.0f * tune_mult;
                v->mod_ratio   = 1.7f + (float)t->op_ratio * 0.025f;
                v->mod_depth   = (float)color * 0.045f;
                v->decay_coeff = env_coeff_from_sec(0.09f + (float)decay * 0.0040f);
                v->body_coeff  = env_coeff_from_sec(0.12f);
                v->mod_coeff   = env_coeff_from_sec(0.085f);
            }
            v->pitch_coeff = env_coeff_from_sec(0.028f);
            break;

        case TRACK_LT:
            if (t->engine == ENGINE_TR808)      v->base_freq = 68.0f + (float)tune * 0.65f;
            else if (t->engine == ENGINE_TR909) v->base_freq = 82.0f + (float)tune * 0.85f;
            else if (t->engine == ENGINE_TR606) v->base_freq = 92.0f + (float)tune * 0.90f;
            else                                v->base_freq = 80.0f + (float)tune * 2.60f;
            v->mod_ratio   = 2.41f + (float)t->op_ratio * 0.014f;
            v->mod_depth   = (t->engine == ENGINE_FM6S) ? ((float)color * 0.04f) : 0.0f;
            v->decay_coeff = env_coeff_from_sec(t->engine == ENGINE_TR606 ? (0.09f + (float)decay * 0.0024f) : (0.14f + (float)decay * 0.0046f));
            v->pitch_coeff = env_coeff_from_sec(t->engine == ENGINE_TR909 ? 0.055f : 0.072f);
            v->click_coeff = env_coeff_from_sec(0.014f);
            v->mod_coeff   = env_coeff_from_sec(0.16f);
            break;

        case TRACK_HC:
            v->clap_timer = 0.0f;
            if (t->engine == ENGINE_TR606) {
                /* TR-606 droge hout/rim percussie */
                v->base_freq   = 390.0f + (float)tune * 2.8f;
                v->body_freq2  = v->base_freq * 1.52f;
                v->decay_coeff = env_coeff_from_sec(0.035f + (float)decay * 0.00095f);
                v->click_coeff = env_coeff_from_sec(0.008f);
            } else if (t->engine == ENGINE_FM6S) {
                v->base_freq   = 440.0f + (float)tune * 3.2f;
                v->mod_ratio   = 1.47f + (float)t->op_ratio * 0.0018f;
                v->decay_coeff = env_coeff_from_sec(0.14f + (float)decay * 0.0055f);
            } else {
                /* TR-808 (3 bursts, ~1.1kHz) & TR-909 (4 bursts, ~1.35kHz) Clap */
                float fc_hz    = (t->engine == ENGINE_TR909 ? 1320.0f : 1080.0f) + ((float)tune - 50.0f) * 12.0f;
                v->svf_f       = 2.0f * sinf(M_PI * fc_hz * TR6S_INV_SAMPLE_RATE);
                if (v->svf_f > 0.92f) v->svf_f = 0.92f;
                v->svf_q       = t->engine == ENGINE_TR909 ? 0.55f : 0.42f;
                v->decay_coeff = env_coeff_from_sec(
                    t->engine == ENGINE_TR909
                        ? (0.13f + (float)decay * 0.0034f)
                        : (0.18f + (float)decay * 0.0052f)
                );
            }
            break;

        case TRACK_CH:
        case TRACK_OH: {
            float fc_hz = (t->engine == ENGINE_TR606 ? 8400.0f : (t->engine == ENGINE_TR808 ? 9800.0f : 10400.0f)) + ((float)color - 50.0f) * 35.0f;
            if (fc_hz > 13200.0f) fc_hz = 13200.0f;
            if (fc_hz < 3200.0f)  fc_hz = 3200.0f;
            v->base_freq   = 0.78f + (float)tune * 0.0044f; /* tune scale */
            /* 2x oversampled SVF zodat hoge hi-hat frequenties (>7.3 kHz) altijd stabiel blijven */
            v->svf_f       = 2.0f * sinf(M_PI * fc_hz * (TR6S_INV_SAMPLE_RATE * 0.5f));
            if (v->svf_f > 0.92f) v->svf_f = 0.92f;
            v->svf_q       = t->engine == ENGINE_TR606 ? 0.65f : 0.78f;
            v->noise_mix   = (t->engine == ENGINE_TR909) ? 0.42f : ((t->engine == ENGINE_FM6S) ? 0.36f : 0.16f);
            v->decay_coeff = env_coeff_from_sec(
                idx == TRACK_OH
                    ? (0.16f + (float)decay * (t->engine == ENGINE_TR606 ? 0.0048f : 0.0068f))
                    : (0.024f + (float)decay * (t->engine == ENGINE_TR606 ? 0.0008f : 0.0012f))
            );
            break;
        }
    }
}

static float render_voice_sample(tr6s_voice_t *v, uint8_t idx) {
    if (!v->active) return 0.0f;
    float s = 0.0f;

    if (idx == TRACK_BD) {
        if (v->engine == ENGINE_TR808) {
            float fc = v->base_freq * (1.0f + v->env_pitch * 1.55f);
            s = sinf(v->phase_c) * v->env_amp * 1.15f;
            s += fast_noise(&v->rng_state) * v->env_click * (0.12f + v->snappy_mix * 0.18f);
            v->phase_c += TWO_PI * fc * TR6S_INV_SAMPLE_RATE;
        } else if (v->engine == ENGINE_TR909) {
            float fc = v->base_freq * (1.0f + v->env_pitch * 2.35f);
            s = (tri_wave(v->phase_c) * 0.65f + sinf(v->phase_c) * 0.55f) * v->env_amp;
            /* Iconic 909 beater click */
            s += fast_noise(&v->rng_state) * v->env_click * 0.36f;
            v->phase_c += TWO_PI * fc * TR6S_INV_SAMPLE_RATE;
        } else if (v->engine == ENGINE_TR606) {
            float fc = v->base_freq * (1.0f + v->env_pitch * 2.6f);
            s = sinf(v->phase_c) * v->env_amp * 1.08f;
            s += fast_noise(&v->rng_state) * v->env_click * 0.24f;
            v->phase_c += TWO_PI * fc * TR6S_INV_SAMPLE_RATE;
        } else {
            float fc = v->base_freq * (1.0f + v->env_pitch * 3.2f);
            float mod = sinf(v->phase_m + v->prev_m * 0.25f) * v->mod_depth * v->env_mod;
            v->prev_m = mod;
            s = sinf(v->phase_c + mod) * v->env_amp;
            v->phase_c += TWO_PI * fc * TR6S_INV_SAMPLE_RATE;
            v->phase_m += TWO_PI * (v->base_freq * v->mod_ratio) * TR6S_INV_SAMPLE_RATE;
            v->env_mod *= v->mod_coeff;
        }
        if (v->phase_c >= TWO_PI) v->phase_c -= TWO_PI;
        if (v->phase_m >= TWO_PI) v->phase_m -= TWO_PI;
        v->env_pitch *= v->pitch_coeff;
        v->env_click *= v->click_coeff;
    } else if (idx == TRACK_SD) {
        if (v->engine == ENGINE_FM6S) {
            float mod = sinf(v->phase_m) * v->mod_depth * v->env_mod;
            float body = sinf(v->phase_c + mod) * v->env_body * 0.65f;
            float n = fast_noise(&v->rng_state) * v->env_amp * (0.4f + v->snappy_mix * 0.5f);
            s = body + n;
            v->phase_c += TWO_PI * v->base_freq * TR6S_INV_SAMPLE_RATE;
            v->phase_m += TWO_PI * (v->base_freq * v->mod_ratio) * TR6S_INV_SAMPLE_RATE;
            v->env_mod *= v->mod_coeff;
        } else {
            /* Dual-resonator body (808=180/330Hz sine, 909=185/334Hz tri, 606=188/348Hz dry) */
            float f1 = v->base_freq * (1.0f + v->env_pitch * (v->engine == ENGINE_TR909 ? 0.5f : 0.14f));
            float f2 = v->body_freq2 * (1.0f + v->env_pitch * (v->engine == ENGINE_TR909 ? 0.5f : 0.14f));
            float b1 = (v->engine == ENGINE_TR909) ? tri_wave(v->phase_c) : sinf(v->phase_c);
            float b2 = (v->engine == ENGINE_TR909) ? tri_wave(v->phase_m) : sinf(v->phase_m);
            float body = (b1 * 0.58f + b2 * 0.40f) * v->env_body;

            float raw_n = fast_noise(&v->rng_state);
            float hp = raw_n - v->svf_lp;
            v->svf_lp += v->svf_f * hp;
            s = body + hp * v->env_amp * (0.20f + v->snappy_mix * 0.85f);

            v->phase_c += TWO_PI * f1 * TR6S_INV_SAMPLE_RATE;
            v->phase_m += TWO_PI * f2 * TR6S_INV_SAMPLE_RATE;
        }
        if (v->phase_c >= TWO_PI) v->phase_c -= TWO_PI;
        if (v->phase_m >= TWO_PI) v->phase_m -= TWO_PI;
        v->env_body  *= v->body_coeff;
        v->env_pitch *= v->pitch_coeff;
    } else if (idx == TRACK_LT) {
        float sweep = (v->engine == ENGINE_TR909) ? 0.85f : 0.45f;
        float fc = v->base_freq * (1.0f + v->env_pitch * sweep);
        if (v->engine == ENGINE_FM6S) {
            float mod = sinf(v->phase_m) * v->mod_depth * v->env_mod;
            s = sinf(v->phase_c + mod) * v->env_amp;
            v->phase_m += TWO_PI * (v->base_freq * v->mod_ratio) * TR6S_INV_SAMPLE_RATE;
            v->env_mod *= v->mod_coeff;
        } else {
            s = ((v->engine == ENGINE_TR909) ? tri_wave(v->phase_c) : sinf(v->phase_c)) * v->env_amp;
            if (v->engine != ENGINE_TR808) s += fast_noise(&v->rng_state) * v->env_click * 0.22f;
        }
        v->phase_c += TWO_PI * fc * TR6S_INV_SAMPLE_RATE;
        if (v->phase_c >= TWO_PI) v->phase_c -= TWO_PI;
        if (v->phase_m >= TWO_PI) v->phase_m -= TWO_PI;
        v->env_pitch *= v->pitch_coeff;
        v->env_click *= v->click_coeff;
    } else if (idx == TRACK_HC) {
        if (v->engine == ENGINE_TR606) {
            s = (tri_wave(v->phase_c) * 0.56f + tri_wave(v->phase_m) * 0.36f) * v->env_amp;
            s += fast_noise(&v->rng_state) * v->env_click * 0.25f;
            v->phase_c += TWO_PI * v->base_freq * TR6S_INV_SAMPLE_RATE;
            v->phase_m += TWO_PI * v->body_freq2 * TR6S_INV_SAMPLE_RATE;
            v->env_click *= v->click_coeff;
        } else if (v->engine == ENGINE_FM6S) {
            float sq1 = sinf(v->phase_c) >= 0.0f ? 0.5f : -0.5f;
            float sq2 = sinf(v->phase_m) >= 0.0f ? 0.5f : -0.5f;
            s = (sq1 + sq2) * 0.5f * v->env_amp;
            v->phase_c += TWO_PI * v->base_freq * TR6S_INV_SAMPLE_RATE;
            v->phase_m += TWO_PI * (v->base_freq * v->mod_ratio) * TR6S_INV_SAMPLE_RATE;
        } else {
            /* 3-burst TR-808 of 4-burst TR-909 clap door resonante SVF bandpass */
            v->clap_timer += TR6S_INV_SAMPLE_RATE;
            float limit = (v->engine == ENGINE_TR909) ? 0.039f : 0.032f;
            float burst = (v->clap_timer < limit && fmodf(v->clap_timer, 0.011f) < 0.0085f) ? 1.0f : v->env_amp;
            float x = fast_noise(&v->rng_state) * burst * 0.9f;
            float hp = x - v->svf_lp - v->svf_q * v->svf_bp;
            v->svf_bp += v->svf_f * hp;
            v->svf_lp += v->svf_f * v->svf_bp;
            s = v->svf_bp;
        }
        if (v->phase_c >= TWO_PI) v->phase_c -= TWO_PI;
        if (v->phase_m >= TWO_PI) v->phase_m -= TWO_PI;
    } else {
        /* 6-oscillator Schmitt-trigger metallic hat bank door resonante SVF highpass/bandpass */
        const float *freqs = (v->engine == ENGINE_TR909 || v->engine == ENGINE_FM6S) ? TR909_HAT_FREQS : TR808_HAT_FREQS;
        float metal = 0.0f;
        for (uint8_t k = 0; k < 6; k++) {
            float freq = freqs[k] * v->base_freq;
            metal += (sinf(v->phase_hat[k]) >= 0.0f ? 0.16f : -0.16f);
            v->phase_hat[k] += TWO_PI * freq * TR6S_INV_SAMPLE_RATE;
            if (v->phase_hat[k] >= TWO_PI) v->phase_hat[k] -= TWO_PI;
        }
        float x = metal + fast_noise(&v->rng_state) * v->noise_mix;
        float hp = 0.0f;
        /* 2x oversampled Chamberlin SVF update */
        for (uint8_t os = 0; os < 2U; os++) {
            hp = x - v->svf_lp - v->svf_q * v->svf_bp;
            v->svf_bp += v->svf_f * hp;
            v->svf_lp += v->svf_f * v->svf_bp;
        }
        s = (v->svf_bp * 0.72f + hp * 0.45f) * v->env_amp;
    }

    v->env_amp *= v->decay_coeff;
    if (v->env_amp < 0.0005f) {
        v->active = false;
    }
    return soft_clip(s * v->drive_amt) * v->vel_gain;
}

void tr6s_engine_render_block(tr6s_engine_t *eng, int16_t *out_interleaved, uint16_t frames) {
    float master = (float)eng->fx.master_volume * 0.01f;
    float dly_mix = (float)eng->fx.delay_mix * 0.0065f;
    float dly_fb  = (float)eng->fx.delay_feedback * 0.0078f;

    /* Simple one-pole DJ filter coeff */
    float filt_alpha = 1.0f;
    if (eng->fx.dj_filter < -2) {
        float norm = 1.0f - (fabsf((float)eng->fx.dj_filter) * 0.02f);
        filt_alpha = 0.04f + norm * norm * 0.9f;
    }

    for (uint16_t n = 0; n < frames; n++) {
        float sum_l = 0.0f;
        float sum_r = 0.0f;

        for (uint8_t i = 0; i < TR6S_TRACKS; i++) {
            float sample = render_voice_sample(&eng->voices[i], i);
            sum_l += sample * eng->voices[i].pan_l;
            sum_r += sample * eng->voices[i].pan_r;
        }

        /* Mono-summed tape delay + compact Schroeder comb reverb */
        float mono = (sum_l + sum_r) * 0.5f;
        float dly_out = eng->delay_buf[eng->delay_ptr];
        eng->delay_buf[eng->delay_ptr] = mono + (dly_out * dly_fb);
        eng->delay_ptr = (eng->delay_ptr + 1U) & 0x3FFFU;

        float rev_out = eng->rev_buf[eng->rev_ptr];
        eng->rev_buf[eng->rev_ptr] = mono + (rev_out * 0.62f);
        eng->rev_ptr = (eng->rev_ptr + 1U) & 0x0FFFU;
        float rev_mix = (float)eng->fx.reverb_mix * 0.0045f;

        sum_l += dly_out * dly_mix + rev_out * rev_mix;
        sum_r += dly_out * dly_mix + rev_out * rev_mix;
        eng->lfo_clock_sec += TR6S_INV_SAMPLE_RATE;

        /* Master one-pole LPF */
        eng->lpf_state_l += filt_alpha * (sum_l - eng->lpf_state_l);
        eng->lpf_state_r += filt_alpha * (sum_r - eng->lpf_state_r);

        float out_l = eng->lpf_state_l * master * (1.0f + (float)eng->fx.drive * 0.01f);
        float out_r = eng->lpf_state_r * master * (1.0f + (float)eng->fx.drive * 0.01f);

#if TR6S_SOFT_CLIP_MASTER
        out_l = soft_clip(out_l);
        out_r = soft_clip(out_r);
#endif

        /* Voed oscilloscope ringbuffer voor 240x240 TFT scherm */
        if ((n & 3U) == 0U) {
            eng->scope_buf[eng->scope_idx] = (out_l + out_r) * 0.5f;
            eng->scope_idx = (eng->scope_idx + 1U) & 0x7FU;
        }

        out_interleaved[n * 2]     = (int16_t)(out_l * 24000.0f);
        out_interleaved[n * 2 + 1] = (int16_t)(out_r * 24000.0f);
    }
}
`;

  const seqH = `/**
 * @file    tr6s_sequencer.h
 * @brief   TR-REC 16-step sequencer met 8 variaties (A-H), Fill, Sub-steps,
 *          Probability, Swing, per-track Last Step en Motion Recording.
 */
#ifndef TR6S_SEQUENCER_H
#define TR6S_SEQUENCER_H

#include "tr6s_config.h"
#include "tr6s_fm_engine.h"

typedef struct {
    bool               active;
    uint8_t            velocity;    /* 1..127 */
    uint8_t            sub_steps;   /* 1..4 ratchet */
    uint8_t            probability; /* 0..100 */
    bool               accent;
    tr6s_motion_lock_t motion;
} tr6s_step_t;

typedef struct {
    tr6s_step_t steps[TR6S_TRACKS][TR6S_STEPS];
    tr6s_step_t fill_steps[TR6S_TRACKS][TR6S_STEPS];
    uint16_t    accent_mask;
} tr6s_variation_t;

typedef struct {
    bool             playing;
    bool             motion_rec;
    bool             fill_active;
    uint16_t         bpm;
    uint8_t          swing; /* 50..75 */
    uint8_t          active_variation;
    uint8_t          selected_track;
    uint8_t          current_step;
    uint8_t          track_step[TR6S_TRACKS];
    uint8_t          last_step[TR6S_TRACKS]; /* 1..16 polyrhythm */
    uint8_t          loop_start;
    uint8_t          loop_len; /* 16 = normaal */
    uint8_t          ui_page;  /* 0=HOME..8=GLO */
    uint8_t          edit_layer; /* 0=MAIN, 1=FILL */
    uint8_t          inspected_step; /* 0..15 voor EDIT */
    uint8_t          roll_rate; /* 0=1/8, 1=1/16, 2=1/32 */
    bool             perf_mode;
    uint8_t          held_fill_mask; /* bits 0..5 = BD..OH vastgehouden */
    uint8_t          fill_rate_idx;  /* 0=x0.5(1/8), 1=x1(1/16), 2=x1.5(1/16T), 3=x2(1/32), 4=x3(1/32T), 5=x4(1/64) */
    uint8_t          fill_velocity;  /* 40..120 */
    float            fill_accum;
    float            samples_accum;
    uint32_t         rng_state;
    tr6s_variation_t variations[TR6S_VARIATIONS];
} tr6s_sequencer_t;

void tr6s_seq_init(tr6s_sequencer_t *seq);
void tr6s_seq_toggle_play(tr6s_sequencer_t *seq);
void tr6s_seq_toggle_step(tr6s_sequencer_t *seq, uint8_t track, uint8_t step);
void tr6s_seq_tick_perf_fill(tr6s_sequencer_t *seq, tr6s_engine_t *eng, uint16_t frames);
void tr6s_seq_tick_samples(tr6s_sequencer_t *seq, tr6s_engine_t *eng, uint16_t frames);

#endif /* TR6S_SEQUENCER_H */
`;

  const seqC = `/**
 * @file    tr6s_sequencer.c
 * @brief   Sample-accurate TR-6S step sequencer clock & ratchet scheduler.
 */
#include "tr6s_sequencer.h"
#include "tr6s_presets.h"
#include <string.h>

static inline uint8_t rng_percent(uint32_t *state) {
    uint32_t x = *state;
    x ^= x << 13; x ^= x >> 17; x ^= x << 5;
    *state = x;
    return (uint8_t)(x % 100U);
}

void tr6s_seq_init(tr6s_sequencer_t *seq) {
    memset(seq, 0, sizeof(*seq));
    seq->bpm           = DEFAULT_PRESET_BPM;
    seq->swing         = DEFAULT_PRESET_SWING;
    seq->loop_len      = TR6S_STEPS;
    seq->fill_rate_idx = 1U;  /* x1 (1/16) */
    seq->fill_velocity = 92U;
    seq->rng_state     = 0xCAFEBABEU;

    for (uint8_t t = 0; t < TR6S_TRACKS; t++) {
        seq->last_step[t] = DEFAULT_KIT_TRACKS[t].last_step;
    }

    for (uint8_t v = 0; v < TR6S_VARIATIONS; v++) {
        const tr6s_variation_preset_t *vp = &DEFAULT_VARIATIONS[v];
        seq->variations[v].accent_mask = vp->accent_mask;
        for (uint8_t t = 0; t < TR6S_TRACKS; t++) {
            for (uint8_t s = 0; s < TR6S_STEPS; s++) {
                tr6s_step_t *st = &seq->variations[v].steps[t][s];
                st->active      = ((vp->tracks[t].step_mask >> s) & 1U) != 0U;
                st->velocity    = 108U;
                st->sub_steps   = vp->tracks[t].substeps[s];
                st->probability = vp->tracks[t].probability[s];

                tr6s_step_t *fl = &seq->variations[v].fill_steps[t][s];
                fl->active      = ((vp->tracks[t].fill_mask >> s) & 1U) != 0U;
                fl->velocity    = 112U;
                fl->sub_steps   = 1U;
                fl->probability = 100U;
            }
        }
    }
}

void tr6s_seq_toggle_play(tr6s_sequencer_t *seq) {
    seq->playing = !seq->playing;
    if (seq->playing) {
        seq->current_step  = 0;
        seq->samples_accum = 999999.0f;
        memset(seq->track_step, 0, sizeof(seq->track_step));
    }
}

void tr6s_seq_toggle_step(tr6s_sequencer_t *seq, uint8_t track, uint8_t step) {
    if (track >= TR6S_TRACKS || step >= TR6S_STEPS) return;
    tr6s_step_t *st = &seq->variations[seq->active_variation].steps[track][step];
    st->active = !st->active;
}

void tr6s_seq_tick_perf_fill(tr6s_sequencer_t *seq, tr6s_engine_t *eng, uint16_t frames) {
    static const float FILL_MULTS[6] = { 0.5f, 1.0f, 1.5f, 2.0f, 3.0f, 4.0f };
    if (!seq->perf_mode || seq->held_fill_mask == 0U) {
        seq->fill_accum = 0.0f;
        return;
    }

    uint8_t idx = seq->fill_rate_idx < 6U ? seq->fill_rate_idx : 1U;
    float samples_per_16th = ((float)TR6S_SAMPLE_RATE * 60.0f) / ((float)seq->bpm * 4.0f);
    float interval = samples_per_16th / FILL_MULTS[idx];
    if (interval < 1058.0f) interval = 1058.0f; /* min ~24ms @ 44.1kHz */

    seq->fill_accum += (float)frames;
    if (seq->fill_accum < interval) return;
    seq->fill_accum -= interval;

    float vel = (float)seq->fill_velocity * 0.01f;
    for (uint8_t t = 0; t < TR6S_TRACKS; t++) {
        if ((seq->held_fill_mask & (1U << t)) != 0U) {
            tr6s_engine_trigger(eng, t, vel, seq->fill_velocity >= 95U, NULL);
        }
    }
}

void tr6s_seq_tick_samples(tr6s_sequencer_t *seq, tr6s_engine_t *eng, uint16_t frames) {
    if (!seq->playing) return;

    float samples_per_16th = ((float)TR6S_SAMPLE_RATE * 60.0f) / ((float)seq->bpm * 4.0f);
    float swing_ratio = ((float)seq->swing - 50.0f) * 0.01f;
    float step_len = (seq->current_step & 1U)
        ? samples_per_16th * (1.0f - swing_ratio)
        : samples_per_16th * (1.0f + swing_ratio);

    seq->samples_accum += (float)frames;
    if (seq->samples_accum < step_len) return;
    seq->samples_accum -= step_len;

    const tr6s_variation_t *var = &seq->variations[seq->active_variation];
    bool global_accent = ((var->accent_mask >> seq->current_step) & 1U) != 0U;

    for (uint8_t t = 0; t < TR6S_TRACKS; t++) {
        uint8_t ts = seq->track_step[t];
        const tr6s_step_t *st = seq->fill_active ? &var->fill_steps[t][ts] : &var->steps[t][ts];
        bool overridden = seq->perf_mode && ((seq->held_fill_mask & (1U << t)) != 0U);

        if (st->active && !overridden) {
#if TR6S_ENABLE_PROBABILITY
            if (st->probability >= 100U || rng_percent(&seq->rng_state) < st->probability)
#endif
            {
                float vel = (float)st->velocity / 127.0f;
                tr6s_engine_trigger(eng, t, vel, st->accent || global_accent,
                                    TR6S_ENABLE_MOTION_REC ? &st->motion : NULL);
            }
        }

        seq->track_step[t] = (uint8_t)((ts + 1U) % seq->last_step[t]);
    }

    uint8_t rel = (uint8_t)((seq->current_step + 1U) % seq->loop_len);
    seq->current_step = (uint8_t)((seq->loop_start + rel) & 0x0FU);
}
`;

  const uiC = `/**
 * @file    tr6s_ui.c
 * @brief   240x240 TFT Display renderer en 27-toets silicone keyboard handler
 *          voor de M-VAVE FM-1 hardware.
 */
#include "tr6s_config.h"
#include "tr6s_fm_engine.h"
#include "tr6s_sequencer.h"
#include <stddef.h>

/* Koppel deze stubs aan de SDK drawing primitives uit m-vave/fm1_open */
extern void fm1_gfx_clear(uint16_t rgb565);
extern void fm1_gfx_fill_rect(int x, int y, int w, int h, uint16_t rgb565);
extern void fm1_gfx_draw_line(int x0, int y0, int x1, int y1, uint16_t rgb565);
extern void fm1_gfx_draw_text(int x, int y, const char *txt, uint16_t rgb565);

static const uint16_t COL_BG     = 0x0841; /* Obsidian */
static const uint16_t COL_GRID   = 0x2124;
static const uint16_t COL_ACCENT = ${
    config.oledTheme === 'amber-dark'
      ? '0xFBA0' /* TR-6S Amber */
      : config.oledTheme === 'phosphor-fm1'
      ? '0xFFE0' /* FM-1 Geel */
      : '0x07E0' /* Retro Groen */
  };
static const uint16_t COL_TEXT   = 0xF7BE;

/* Mapping van de 27 fysieke FM-1 toetsen (F3..G5) naar witte step-indices (0..15)
 * of zwarte functietoetsen (16..21 = BD..OH, 22 = FILL, 23 = MUTE, 24 = VAR, 25 = HIT, 26 = CLR) */
static const uint8_t FM1_KEY_MAP[27] = {
    0, 16, 1, 17, 2, 18, 3,          /* F3..B3  */
    4, 19, 5, 20, 6,                 /* C4..E4  */
    7, 21, 8, 22, 9, 23, 10,         /* F4..B4  */
    11, 24, 12, 25, 13,              /* C5..E5  */
    14, 26, 15                       /* F5..G5  */
};

void tr6s_ui_handle_encoder(tr6s_sequencer_t *seq, tr6s_engine_t *eng,
                            fm1_encoder_e enc, int8_t delta) {
    tr6s_track_params_t *t = &eng->tracks[seq->selected_track];
    int16_t val = 0;

    if (seq->perf_mode && seq->held_fill_mask != 0U) {
        if (enc == ENC_K1) {
            int16_t r = (int16_t)seq->fill_rate_idx + (delta > 0 ? 1 : -1);
            seq->fill_rate_idx = (uint8_t)(r < 0 ? 0 : (r > 5 ? 5 : r));
            return;
        }
        if (enc == ENC_K4) {
            val = (int16_t)seq->fill_velocity + delta;
            seq->fill_velocity = (uint8_t)(val < 40 ? 40 : (val > 120 ? 120 : val));
            return;
        }
    }
    if (seq->ui_page == 6U && enc == ENC_K4) {
        val = (int16_t)seq->fill_velocity + delta;
        seq->fill_velocity = (uint8_t)(val < 40 ? 40 : (val > 120 ? 120 : val));
        return;
    }

    switch (enc) {
        case ENC_K1:     val = (int16_t)t->tune  + delta; t->tune  = (uint8_t)(val < 0 ? 0 : (val > 100 ? 100 : val)); break;
        case ENC_K2:     val = (int16_t)t->decay + delta; t->decay = (uint8_t)(val < 0 ? 0 : (val > 100 ? 100 : val)); break;
        case ENC_K3:     val = (int16_t)t->color + delta; t->color = (uint8_t)(val < 0 ? 0 : (val > 100 ? 100 : val)); break;
        case ENC_K4:     val = (int16_t)t->drive + delta; t->drive = (uint8_t)(val < 0 ? 0 : (val > 100 ? 100 : val)); break;
        case ENC_MASTER: val = (int16_t)eng->fx.master_volume + delta; eng->fx.master_volume = (uint8_t)(val < 0 ? 0 : (val > 100 ? 100 : val)); break;
        case ENC_SELECT: seq->selected_track = (uint8_t)((seq->selected_track + TR6S_TRACKS + (delta > 0 ? 1 : -1)) % TR6S_TRACKS); break;
        case ENC_ALGO:   t->engine = (tr6s_engine_e)(((int)t->engine + 4 + (delta > 0 ? 1 : -1)) % 4); break;
        default: break;
    }

#if TR6S_ENABLE_MOTION_REC
    if (seq->playing && seq->motion_rec) {
        tr6s_step_t *st = &seq->variations[seq->active_variation]
                              .steps[seq->selected_track][seq->current_step];
        if (enc == ENC_K1) { st->motion.has_tune  = true; st->motion.tune  = t->tune; }
        if (enc == ENC_K2) { st->motion.has_decay = true; st->motion.decay = t->decay; }
        if (enc == ENC_K3) { st->motion.has_color = true; st->motion.color = t->color; }
        if (enc == ENC_K4) { st->motion.has_drive = true; st->motion.drive = t->drive; }
    }
#endif
}

void tr6s_ui_handle_key(tr6s_sequencer_t *seq, tr6s_engine_t *eng, uint8_t key_idx, bool down) {
    if (key_idx >= 27U) return;
    uint8_t mapped = FM1_KEY_MAP[key_idx];
    if (!down) {
        if (mapped >= 16U && mapped < 22U) {
            seq->held_fill_mask &= (uint8_t)~(1U << (mapped - 16U));
        }
        if (mapped == 22U) seq->fill_active = false;
        return;
    }
#if TR6S_KEY_LAYOUT == KEY_LAYOUT_TR_REC_16
    if (mapped < 16U) {
        if (seq->ui_page == 8U) {
            /* GLO modus: witte toetsen schakelen Global Accent 01..16 */
            seq->variations[seq->active_variation].accent_mask ^= (uint16_t)(1U << mapped);
        } else {
            /* 16 witte toetsen (F3..G5) = TR-REC Steps 01..16 op actieve laag (MAIN/FILL) */
            seq->inspected_step = mapped;
            tr6s_step_t *st = seq->edit_layer
                ? &seq->variations[seq->active_variation].fill_steps[seq->selected_track][mapped]
                : &seq->variations[seq->active_variation].steps[seq->selected_track][mapped];
            st->active = !st->active;
        }
    } else if (mapped < 22U) {
        uint8_t track = mapped - 16U;
        seq->selected_track = track;
        if (seq->perf_mode) {
            seq->held_fill_mask |= (uint8_t)(1U << track);
            seq->fill_accum = 0.0f;
            tr6s_engine_trigger(eng, track, (float)seq->fill_velocity * 0.01f, seq->fill_velocity >= 95U, NULL);
        } else {
            tr6s_engine_trigger(eng, track, 0.92f, false, NULL);
        }
    } else if (mapped == 22U) {
        seq->fill_active = true; /* G#4 hold = Fill-in */
    } else if (mapped == 23U) {
        eng->tracks[seq->selected_track].muted = !eng->tracks[seq->selected_track].muted; /* A#4 */
    } else if (mapped == 24U) {
        seq->active_variation = (uint8_t)((seq->active_variation + 1U) % TR6S_VARIATIONS); /* C#5 */
    } else if (mapped == 25U) {
        /* D#5 context-actie: EDIT=ACC, SEL=SOLO, anders trigger */
        if (seq->ui_page == 1U) {
            tr6s_step_t *st = seq->edit_layer
                ? &seq->variations[seq->active_variation].fill_steps[seq->selected_track][seq->inspected_step]
                : &seq->variations[seq->active_variation].steps[seq->selected_track][seq->inspected_step];
            st->accent = !st->accent;
        } else if (seq->ui_page == 5U) {
            eng->tracks[seq->selected_track].solo = !eng->tracks[seq->selected_track].solo;
        } else {
            tr6s_engine_trigger(eng, seq->selected_track, 0.95f, false, NULL);
        }
    } else if (mapped == 26U) {
        if (seq->ui_page == 8U) {
            seq->variations[seq->active_variation].accent_mask = 0U;
        } else {
            tr6s_step_t *row = seq->edit_layer
                ? seq->variations[seq->active_variation].fill_steps[seq->selected_track]
                : seq->variations[seq->active_variation].steps[seq->selected_track];
            for (uint8_t s = 0; s < TR6S_STEPS; s++) row[s].active = false;
        }
    }
#else
    if (mapped < TR6S_TRACKS) {
        seq->selected_track = mapped;
        tr6s_engine_trigger(eng, mapped, 0.9f, false, NULL);
    }
#endif
}

void tr6s_ui_render(const tr6s_sequencer_t *seq, const tr6s_engine_t *eng) {
    fm1_gfx_clear(COL_BG);

    /* Oscilloscope (FM-1 middenvenster) */
    for (int x = 0; x < 127; x++) {
        int y0 = 64 - (int)(eng->scope_buf[x] * 34.0f);
        int y1 = 64 - (int)(eng->scope_buf[x + 1] * 34.0f);
        fm1_gfx_draw_line(x + 56, y0, x + 57, y1, COL_ACCENT);
    }

    /* 16-step TR-REC matrix */
    const tr6s_variation_t *var = &seq->variations[seq->active_variation];
    for (uint8_t s = 0; s < TR6S_STEPS; s++) {
        bool on = var->steps[seq->selected_track][s].active;
        bool head = seq->playing && (seq->current_step == s);
        int x = 8 + s * 14;
        fm1_gfx_fill_rect(x, 128, 12, 26, head ? COL_TEXT : (on ? COL_ACCENT : COL_GRID));
    }

    /* K1..K4 label strip */
    fm1_gfx_draw_text(8,   216, "TUNE",  COL_TEXT);
    fm1_gfx_draw_text(68,  216, "DECAY", COL_TEXT);
    fm1_gfx_draw_text(128, 216, "COLOR", COL_TEXT);
    fm1_gfx_draw_text(188, 216, "DRIVE", COL_TEXT);
}
`;

  const appMainC = `/**
 * @file    app_main.c
 * @brief   M-VAVE FM-1 Open SDK applicatie-entry point voor FM1-TR6S firmware.
 */
#include "tr6s_config.h"
#include "tr6s_fm_engine.h"
#include "tr6s_sequencer.h"
#include <stddef.h>

extern void tr6s_ui_handle_encoder(tr6s_sequencer_t *seq, tr6s_engine_t *eng,
                                   fm1_encoder_e enc, int8_t delta);
extern void tr6s_ui_handle_key(tr6s_sequencer_t *seq, tr6s_engine_t *eng,
                               uint8_t key_idx, bool down);
extern void tr6s_ui_render(const tr6s_sequencer_t *seq, const tr6s_engine_t *eng);

static tr6s_engine_t    g_engine;
static tr6s_sequencer_t g_seq;

void app_init(void) {
    tr6s_engine_init(&g_engine);
    tr6s_seq_init(&g_seq);
}

/* Wordt aangeroepen door de I2S/CS4344 audio-interrupt thread */
void app_audio_callback(int16_t *pcm_stereo, uint16_t frames) {
    tr6s_seq_tick_samples(&g_seq, &g_engine, frames);
    tr6s_seq_tick_perf_fill(&g_seq, &g_engine, frames);
    tr6s_engine_render_block(&g_engine, pcm_stereo, frames);
}

/* UI refresh (~30 FPS op de AC7911B main loop) */
void app_tick_ui(void) {
    tr6s_ui_render(&g_seq, &g_engine);
}

/* Hardware knoppen en encoders (volledige 2x6 matrix + OCT-/OCT+) */
void app_on_button(fm1_button_e btn, bool pressed) {
    if (!pressed) return;
    switch (btn) {
        case BTN_PLAY:      tr6s_seq_toggle_play(&g_seq); break;
        case BTN_REC:       g_seq.motion_rec = !g_seq.motion_rec; break;
        case BTN_HOME:      g_seq.ui_page = 0U; break;
        case BTN_EDIT:      g_seq.edit_layer = (g_seq.ui_page == 1U) ? (uint8_t)(!g_seq.edit_layer) : g_seq.edit_layer; g_seq.ui_page = 1U; break;
        case BTN_FX:        g_seq.ui_page = 2U; break;
        case BTN_ENV:       g_seq.ui_page = 3U; break;
        case BTN_LFO:       g_seq.ui_page = 4U; break;
        case BTN_SEL:       g_seq.ui_page = 5U; break;
        case BTN_ARP:
            if (g_seq.ui_page == 6U) {
                g_seq.perf_mode = !g_seq.perf_mode;
                if (!g_seq.perf_mode) g_seq.held_fill_mask = 0U;
            }
            g_seq.ui_page = 6U;
            break;
        case BTN_SEQ:       g_seq.ui_page = 7U; break;
        case BTN_GLO:       g_seq.ui_page = 8U; break;
        case BTN_OCT_MINUS: g_seq.active_variation = (uint8_t)((g_seq.active_variation + TR6S_VARIATIONS - 1U) % TR6S_VARIATIONS); break;
        case BTN_OCT_PLUS:  g_seq.active_variation = (uint8_t)((g_seq.active_variation + 1U) % TR6S_VARIATIONS); break;
        default: break;
    }
}

void app_on_encoder(fm1_encoder_e enc, int8_t delta) {
    tr6s_ui_handle_encoder(&g_seq, &g_engine, enc, delta);
}

void app_on_key(uint8_t key_idx, bool pressed) {
    tr6s_ui_handle_key(&g_seq, &g_engine, key_idx, pressed);
}

/* USB-C MIDI / 3.5mm TRS MIDI IN handler */
void app_handle_midi_note_on(uint8_t channel, uint8_t note, uint8_t velocity) {
    if (channel != TR6S_MIDI_CHANNEL || velocity == 0) return;
    float vel = (float)velocity / 127.0f;
    switch (note) {
        case MIDI_NOTE_BD: tr6s_engine_trigger(&g_engine, TRACK_BD, vel, false, NULL); break;
        case MIDI_NOTE_SD: tr6s_engine_trigger(&g_engine, TRACK_SD, vel, false, NULL); break;
        case MIDI_NOTE_LT: tr6s_engine_trigger(&g_engine, TRACK_LT, vel, false, NULL); break;
        case MIDI_NOTE_HC: tr6s_engine_trigger(&g_engine, TRACK_HC, vel, false, NULL); break;
        case MIDI_NOTE_CH: tr6s_engine_trigger(&g_engine, TRACK_CH, vel, false, NULL); break;
        case MIDI_NOTE_OH: tr6s_engine_trigger(&g_engine, TRACK_OH, vel, false, NULL); break;
        default: break;
    }
}
`;

  const installPs1 = `<#
  M-VAVE FM-1 TR-6S - Official m-vave/fm1_open SDK Setup & Build Script (Windows PowerShell)

  IMPORTANT:
  - Flashing an unlinked or fabricated binary can brick your FM-1.
  - Real FM-1 firmware builds require Windows x64 + JieLi Windows toolchain 2.5.3
    (PI32v2 clang 4.0.1, normally at C:\\JL\\pi32) and produce:
      build\\dx7\\generated\\FM1_OFFICIAL_OPEN.fwsc
  - The exported C files in this ZIP (tr6s_fm_engine.c, tr6s_sequencer.c, tr6s_ui.c,
    app_main.c) contain the standalone TR-6S DSP/sequencer logic with stub callbacks.
    They are copied into reference\\tr6s\\ so m-vave/fm1_open\\app\\ is never overwritten.
#>
param(
  [string]$Toolchain = $(if ($env:FM1_PI32_TOOLCHAIN) { $env:FM1_PI32_TOOLCHAIN } else { "C:\\JL\\pi32" }),
  [string]$SdkRoot   = $(if ($env:FM1_OPEN_DIR) { $env:FM1_OPEN_DIR } else { Join-Path $PSScriptRoot "..\\fm1_open" }),
  [switch]$BuildOfficialSdk
)

$ErrorActionPreference = "Stop"

Write-Host "========================================================"
Write-Host "  M-VAVE FM-1 TR-6S - SDK Setup & .fwsc Firmware Builder"
Write-Host "========================================================"
Write-Host ""

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "ERROR: git not found. Install Git for Windows from https://git-scm.com/" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path $SdkRoot)) {
  Write-Host "Cloning official m-vave/fm1_open SDK into: $SdkRoot"
  git clone https://github.com/m-vave/fm1_open.git $SdkRoot
} else {
  Write-Host "OK: Found existing m-vave/fm1_open SDK at: $SdkRoot"
}

$RefDir = Join-Path $SdkRoot "reference\\tr6s"
New-Item -ItemType Directory -Force -Path $RefDir | Out-Null
Get-ChildItem -Path (Join-Path $PSScriptRoot "*") -Include *.c,*.h | Copy-Item -Destination $RefDir -Force
Write-Host "OK: Copied TR-6S C source files to: $RefDir"
Write-Host "    (m-vave/fm1_open\\app\\ was left untouched for safety.)"
Write-Host ""

$ClangExe = Join-Path $Toolchain "bin\\clang.exe"
$NmExe    = Join-Path $Toolchain "bin\\llvm-nm.exe"
$HasToolchain = (Test-Path $ClangExe) -and (Test-Path $NmExe)

if (-not $HasToolchain) {
  Write-Host "NOTE: JieLi Windows toolchain 2.5.3 not found at: $Toolchain" -ForegroundColor Yellow
  Write-Host "1. Download 2.5.3.exe:"
  Write-Host "   https://jl-update.oss-cn-shenzhen.aliyuncs.com/2.5.3.exe"
  Write-Host "2. Install it (default path: C:\\JL\\pi32)."
  Write-Host "   Expected SHA-256 of pi32\\bin\\clang.exe:"
  Write-Host "   d4bc97cf421c1ccc373dd8924ce88720ff7457b3f1478d15df4aeda6ae923bce"
  Write-Host "3. Re-run this script (or pass -Toolchain 'D:\\path\\to\\pi32')."
  Write-Host ""
  Write-Host "Next steps after installing the toolchain:"
  Write-Host "  - Verify toolchain works (builds stock FM1_OFFICIAL_OPEN.fwsc):"
  Write-Host "      .\\install_firmware.ps1 -BuildOfficialSdk"
  Write-Host "  - Or run directly inside \${SdkRoot}:"
  Write-Host "      .\\sdk\\Build.ps1 -FirmwareOnly -Toolchain '$Toolchain'"
  exit 0
}

Write-Host "OK: Found JieLi pi32 toolchain at: $Toolchain"
Write-Host "    clang.exe  : $ClangExe"
Write-Host "    llvm-nm.exe: $NmExe"
Write-Host ""

if (-not $BuildOfficialSdk) {
  Write-Host "SDK & toolchain are ready."
  Write-Host ""
  Write-Host "To verify your build environment by compiling the official FM1_OFFICIAL_OPEN.fwsc:"
  Write-Host "  .\\install_firmware.ps1 -BuildOfficialSdk"
  Write-Host ""
  Write-Host "To build a custom TR-6S .fwsc:"
  Write-Host "  1. Wire tr6s_fm_engine.c, tr6s_sequencer.c, tr6s_fm1_adapter.c, tr6s_presets.h, and tr6s_ui.c"
  Write-Host "     into $SdkRoot\\app\\ using the real m-vave/fm1_open callback API"
  Write-Host "     (sdk\\Build.ps1 checks required SDK symbols with llvm-nm.exe)."
  Write-Host "  2. Run from \${SdkRoot}:"
  Write-Host "       .\\sdk\\Build.ps1 -FirmwareOnly -Toolchain '$Toolchain'"
  Write-Host "  3. Output firmware package:"
  Write-Host "       build\\dx7\\generated\\FM1_OFFICIAL_OPEN.fwsc"
  Write-Host "  4. Back up factory presets/firmware (note: newer units may use UC25HQ80 flash),"
  Write-Host "     then flash in Chrome/Edge at https://open.m-vave.com/fm1-workbench"
  exit 0
}

Push-Location $SdkRoot
try {
  Write-Host "Building FM1_OFFICIAL_OPEN.fwsc with sdk\\Build.ps1 ..."
  & (Join-Path $SdkRoot "sdk\\Build.ps1") -FirmwareOnly -Toolchain $Toolchain
  $Fwsc = Join-Path $SdkRoot "build\\dx7\\generated\\FM1_OFFICIAL_OPEN.fwsc"
  if (Test-Path $Fwsc) {
    Write-Host ""
    Write-Host "SUCCESS: Built firmware package at:" -ForegroundColor Green
    Write-Host "  $Fwsc"
    Write-Host ""
    Write-Host "Safety reminder:"
    Write-Host "  - Always back up factory projects, voices, and samples first."
    Write-Host "  - Keep USB-C power connected during the entire update."
    Write-Host "  - Flash using FM1 Workbench: https://open.m-vave.com/fm1-workbench"
  } else {
    Write-Host "Build completed, check build\\dx7\\generated\\ for output files."
  }
} finally {
  Pop-Location
}
`;

  const installSh = `#!/usr/bin/env bash
set -euo pipefail

# M-VAVE FM-1 TR-6S — Official m-vave/fm1_open SDK Helper (macOS / Linux / WSL)
# Note: Real .fwsc firmware builds require Windows x64 + PowerShell + JieLi
#       Windows toolchain 2.5.3 (C:\\JL\\pi32) using sdk/Build.ps1.
SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
SDK_ROOT="\${FM1_OPEN_DIR:-$SCRIPT_DIR/../fm1_open}"

echo "========================================================"
echo "  M-VAVE FM-1 TR-6S - SDK Setup (macOS / Linux / WSL)"
echo "========================================================"

if ! command -v git >/dev/null 2>&1; then
  echo "ERROR: git not found. Please install git and try again."
  exit 1
fi

if [ ! -d "$SDK_ROOT" ]; then
  echo "Cloning official SDK into $SDK_ROOT ..."
  git clone https://github.com/m-vave/fm1_open.git "$SDK_ROOT"
else
  echo "OK: Found existing SDK at $SDK_ROOT"
fi

REF_DIR="$SDK_ROOT/reference/tr6s"
mkdir -p "$REF_DIR"
cp -f "$SCRIPT_DIR"/*.c "$SCRIPT_DIR"/*.h "$REF_DIR/"
echo "OK: Copied TR-6S reference C source files to $REF_DIR"
echo "    (m-vave/fm1_open/app/ was left untouched for safety.)"
echo ""
echo "IMPORTANT: Building a real FM1_OFFICIAL_OPEN.fwsc firmware image requires"
echo "Windows x64 + PowerShell + JieLi Windows toolchain 2.5.3 (PI32v2 clang 4.0.1):"
echo "  https://jl-update.oss-cn-shenzhen.aliyuncs.com/2.5.3.exe"
echo ""
echo "On Windows (PowerShell), run:"
echo "  powershell -ExecutionPolicy Bypass -File .\\install_firmware.ps1"
echo ""
echo "Output firmware file: build/dx7/generated/FM1_OFFICIAL_OPEN.fwsc"
echo "Flasher (Chrome/Edge): https://open.m-vave.com/fm1-workbench"
echo "Always back up your factory presets/voices/samples before flashing."
`;

  const installBat = `@echo off
setlocal

REM M-VAVE FM-1 TR-6S - Windows Launcher for install_firmware.ps1
set "SCRIPT_DIR=%~dp0"

echo ========================================================
echo   M-VAVE FM-1 TR-6S - .fwsc Firmware Setup (Windows)
echo ========================================================
echo.

where powershell >nul 2>&1
if errorlevel 1 (
  echo ERROR: PowerShell not found.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%SCRIPT_DIR%install_firmware.ps1" %*
set "RC=%ERRORLEVEL%"
echo.
pause
exit /b %RC%
`;

  const adapterH = `/**
 * @file    tr6s_fm1_adapter.h
 * @brief   Clean-room adapter mapping FM1-TR6S onto the real M-VAVE FM-1
 *          (WL82 / AC791N) audio block and input matrix contracts used by
 *          m-vave/fm1_open.
 *
 *          This file contains original code only (no GPL/binary SDK code).
 *          See INTEGRATION.md before linking with m-vave/fm1_open.
 */
#ifndef TR6S_FM1_ADAPTER_H
#define TR6S_FM1_ADAPTER_H

#include "tr6s_config.h"
#include "tr6s_fm_engine.h"
#include "tr6s_sequencer.h"

/* Place hot audio-path helpers in RAM when building inside m-vave/fm1_open */
#ifndef TR6S_DSP_CODE
#ifdef FM1_DSP_CODE
#define TR6S_DSP_CODE FM1_DSP_CODE
#else
#define TR6S_DSP_CODE
#endif
#endif

/* Real M-VAVE FM-1 ALNK0 block & hardware input matrix dimensions */
#define TR6S_FM1_BLOCK_FRAMES   128U
#define TR6S_FM1_CHANNELS       2U
#define TR6S_FM1_BLOCK_WORDS    (TR6S_FM1_BLOCK_FRAMES * TR6S_FM1_CHANNELS)
#define TR6S_FM1_HW_RATE_HZ     44118U
#define TR6S_FM1_NBUTTONS       14U
#define TR6S_FM1_NPIANO_KEYS    27U
#define TR6S_FM1_NKEYS_TOTAL    (TR6S_FM1_NBUTTONS + TR6S_FM1_NPIANO_KEYS)
#define TR6S_FM1_NENCODERS      7U

/* Q23 signed integer range matching FM-1 24-bit stereo DAC pipeline */
#define TR6S_Q23_MAX            8388607
#define TR6S_Q23_MIN            (-8388608)

typedef struct {
    tr6s_engine_t    engine;
    tr6s_sequencer_t seq;
    uint32_t         prev_buttons;
    uint32_t         prev_notes;
    int16_t          scratch_pcm[TR6S_FM1_BLOCK_WORDS];
} tr6s_fm1_state_t;

void tr6s_fm1_init(tr6s_fm1_state_t *st);

/* Process button/key edge transitions from raw FM-1 matrix bitmasks */
void tr6s_fm1_poll_buttons(tr6s_fm1_state_t *st, uint32_t button_mask);
void tr6s_fm1_poll_notes(tr6s_fm1_state_t *st, uint32_t note_mask);
void tr6s_fm1_poll_encoders(tr6s_fm1_state_t *st, const int16_t enc_deltas[TR6S_FM1_NENCODERS]);

/* Trigger a drum voice from incoming MIDI Note On */
void tr6s_fm1_midi_note_on(tr6s_fm1_state_t *st, uint8_t channel, uint8_t note, uint8_t velocity);

/* Render one 128-frame stereo block directly into Q23 int32_t samples
 * (ready to mix into the buffer passed to fm1_output_mix()).
 * If mix_into_output is true, output is added and saturated to Q23. */
TR6S_DSP_CODE void tr6s_fm1_render_q23(tr6s_fm1_state_t *st, int32_t *q23_stereo_out,
                                       uint16_t frames, bool mix_into_output);

#endif /* TR6S_FM1_ADAPTER_H */
`;

  const adapterC = `/**
 * @file    tr6s_fm1_adapter.c
 * @brief   Clean-room audio (Q23) & hardware input adapter for M-VAVE FM-1.
 */
#include "tr6s_fm1_adapter.h"
#include <stddef.h>

extern void tr6s_ui_handle_encoder(tr6s_sequencer_t *seq, tr6s_engine_t *eng,
                                   fm1_encoder_e enc, int8_t delta);
extern void tr6s_ui_handle_key(tr6s_sequencer_t *seq, tr6s_engine_t *eng,
                               uint8_t key_idx, bool down);

/* Map the 14 physical button bits into fm1_button_e order */
static const fm1_button_e FM1_BTN_MAP[TR6S_FM1_NBUTTONS] = {
    BTN_FX, BTN_SEL, BTN_ENV, BTN_LFO, BTN_EDIT, BTN_GLO,
    BTN_HOME, BTN_SAVE, BTN_ARP, BTN_SEQ, BTN_PLAY, BTN_REC,
    BTN_OCT_MINUS, BTN_OCT_PLUS
};

/* Map the 7 physical quadrature encoders (0..3 right panel, 4..6 left panel) */
static const fm1_encoder_e FM1_ENC_MAP[TR6S_FM1_NENCODERS] = {
    ENC_K1, ENC_K2, ENC_K3, ENC_K4,
    ENC_SELECT, ENC_PRESETS, ENC_ALGO
};

static inline int32_t clamp_q23(int32_t x) {
    if (x > TR6S_Q23_MAX) return TR6S_Q23_MAX;
    if (x < TR6S_Q23_MIN) return TR6S_Q23_MIN;
    return x;
}

static void dispatch_button(tr6s_fm1_state_t *st, fm1_button_e btn, bool pressed) {
    if (!pressed) return;
    tr6s_sequencer_t *seq = &st->seq;
    switch (btn) {
        case BTN_PLAY:      tr6s_seq_toggle_play(seq); break;
        case BTN_REC:       seq->motion_rec = !seq->motion_rec; break;
        case BTN_HOME:      seq->ui_page = 0U; break;
        case BTN_EDIT:      seq->edit_layer = (seq->ui_page == 1U) ? (uint8_t)(!seq->edit_layer) : seq->edit_layer; seq->ui_page = 1U; break;
        case BTN_FX:        seq->ui_page = 2U; break;
        case BTN_ENV:       seq->ui_page = 3U; break;
        case BTN_LFO:       seq->ui_page = 4U; break;
        case BTN_SEL:       seq->ui_page = 5U; break;
        case BTN_ARP:
            if (seq->ui_page == 6U) {
                seq->perf_mode = !seq->perf_mode;
                if (!seq->perf_mode) seq->held_fill_mask = 0U;
            }
            seq->ui_page = 6U;
            break;
        case BTN_SEQ:       seq->ui_page = 7U; break;
        case BTN_GLO:       seq->ui_page = 8U; break;
        case BTN_OCT_MINUS: seq->active_variation = (uint8_t)((seq->active_variation + TR6S_VARIATIONS - 1U) % TR6S_VARIATIONS); break;
        case BTN_OCT_PLUS:  seq->active_variation = (uint8_t)((seq->active_variation + 1U) % TR6S_VARIATIONS); break;
        default: break;
    }
}

void tr6s_fm1_init(tr6s_fm1_state_t *st) {
    if (!st) return;
    tr6s_engine_init(&st->engine);
    tr6s_seq_init(&st->seq);
    st->prev_buttons = 0U;
    st->prev_notes   = 0U;
}

void tr6s_fm1_poll_buttons(tr6s_fm1_state_t *st, uint32_t button_mask) {
    if (!st) return;
    uint32_t changed = button_mask ^ st->prev_buttons;
    for (uint8_t i = 0; i < TR6S_FM1_NBUTTONS; i++) {
        uint32_t bit = 1U << i;
        if ((changed & bit) != 0U) {
            dispatch_button(st, FM1_BTN_MAP[i], (button_mask & bit) != 0U);
        }
    }
    st->prev_buttons = button_mask;
}

void tr6s_fm1_poll_notes(tr6s_fm1_state_t *st, uint32_t note_mask) {
    if (!st) return;
    uint32_t changed = note_mask ^ st->prev_notes;
    for (uint8_t k = 0; k < TR6S_FM1_NPIANO_KEYS; k++) {
        uint32_t bit = 1U << k;
        if ((changed & bit) != 0U) {
            tr6s_ui_handle_key(&st->seq, &st->engine, k, (note_mask & bit) != 0U);
        }
    }
    st->prev_notes = note_mask;
}

void tr6s_fm1_poll_encoders(tr6s_fm1_state_t *st, const int16_t enc_deltas[TR6S_FM1_NENCODERS]) {
    if (!st || !enc_deltas) return;
    for (uint8_t i = 0; i < TR6S_FM1_NENCODERS; i++) {
        int16_t d = enc_deltas[i];
        if (d != 0) {
            int8_t clamped = (int8_t)(d > 127 ? 127 : (d < -128 ? -128 : d));
            tr6s_ui_handle_encoder(&st->seq, &st->engine, FM1_ENC_MAP[i], clamped);
        }
    }
}

void tr6s_fm1_midi_note_on(tr6s_fm1_state_t *st, uint8_t channel, uint8_t note, uint8_t velocity) {
    if (!st || channel != TR6S_MIDI_CHANNEL || velocity == 0U) return;
    float vel = (float)velocity / 127.0f;
    switch (note) {
        case MIDI_NOTE_BD: tr6s_engine_trigger(&st->engine, TRACK_BD, vel, false, NULL); break;
        case MIDI_NOTE_SD: tr6s_engine_trigger(&st->engine, TRACK_SD, vel, false, NULL); break;
        case MIDI_NOTE_LT: tr6s_engine_trigger(&st->engine, TRACK_LT, vel, false, NULL); break;
        case MIDI_NOTE_HC: tr6s_engine_trigger(&st->engine, TRACK_HC, vel, false, NULL); break;
        case MIDI_NOTE_CH: tr6s_engine_trigger(&st->engine, TRACK_CH, vel, false, NULL); break;
        case MIDI_NOTE_OH: tr6s_engine_trigger(&st->engine, TRACK_OH, vel, false, NULL); break;
        default: break;
    }
}

TR6S_DSP_CODE void tr6s_fm1_render_q23(tr6s_fm1_state_t *st, int32_t *q23_stereo_out,
                                       uint16_t frames, bool mix_into_output) {
    if (!st || !q23_stereo_out || frames == 0U) return;
    uint16_t offset = 0U;
    while (offset < frames) {
        uint16_t chunk = (uint16_t)(frames - offset);
        if (chunk > TR6S_FM1_BLOCK_FRAMES) chunk = TR6S_FM1_BLOCK_FRAMES;

        tr6s_seq_tick_samples(&st->seq, &st->engine, chunk);
        tr6s_seq_tick_perf_fill(&st->seq, &st->engine, chunk);
        tr6s_engine_render_block(&st->engine, st->scratch_pcm, chunk);

        uint16_t words = (uint16_t)(chunk * TR6S_FM1_CHANNELS);
        uint16_t base  = (uint16_t)(offset * TR6S_FM1_CHANNELS);
        for (uint16_t i = 0; i < words; i++) {
            /* Promote signed 16-bit PCM to Q23 (shift left 7 bits = x128) */
            int32_t s = ((int32_t)st->scratch_pcm[i]) << 7;
            q23_stereo_out[base + i] = mix_into_output
                ? clamp_q23(q23_stereo_out[base + i] + s)
                : clamp_q23(s);
        }
        offset = (uint16_t)(offset + chunk);
    }
}
`;

  const integrationMd = `# Clean-Room Integration Guide: FM1-TR6S → \`m-vave/fm1_open\`

This guide maps the standalone TR-6S C99 modules onto the **verified \`m-vave/fm1_open\` API** (WL82 / AC791N, ALNK0 24-bit stereo, 128-frame Q23 blocks) **without bundling any GPL or proprietary binary SDK files in this repository**.

## 1. Verified Hardware & SDK Contracts
| Subsystem | \`m-vave/fm1_open\` Contract | TR-6S Adapter Mapping |
| --- | --- | --- |
| Audio format | \`FM1_SAMPLE_RATE = 44100\`, \`FM1_BLOCK_FRAMES = 128\`, \`FM1_BLOCK_WORDS = 256\` (Q23 \`int32_t\` stereo) | \`tr6s_fm1_render_q23()\` promotes \`int16_t\` PCM to Q23 and saturates to \`[-8388608, 8388607]\` |
| Hardware clock | ALNK0 @ \`FM1_AUDIO_HARDWARE_RATE = 44118 Hz\` | Keep logical DSP rate at \`44100 Hz\` (matches \`sdk/include/fm1_block.h\`) |
| Audio output hook | \`fm1_output_mix(int32_t *output)\` in \`app/audio_output.h\` | Call \`tr6s_fm1_render_q23(&g_tr6s, output, 128, true)\` immediately before \`fm1_output_mix(output)\` |
| Input matrix | \`FM1_NKEY = 41\` (\`14\` buttons + \`27\` piano keys), \`FM1_NENC = 7\` encoders | Feed raw button/note bitmasks & encoder step deltas into \`tr6s_fm1_poll_*()\` (verify button/encoder index order against \`app/board/fm1_input.h\`) |
| Master volume | Physical ADC via \`groove_master_update(unsigned adc)\` | Route master gain separately via \`fm1_output_mix()\` or update \`g_tr6s.engine.fx.master_volume\` |
| Hot DSP code | \`FM1_DSP_CODE\` (\`.volatile_ram_code\`) | \`TR6S_DSP_CODE\` automatically inherits \`FM1_DSP_CODE\` when defined |
| Version header | \`app/version.h\` (\`FM1_RELEASE_VERSION\`, \`FM1_UPDATE_PRODUCT\`) | Keep compatible \`"V14"\` / \`"FM-1_8xxxxxx"\` format checked by \`sdk/Build.ps1\` |

## 2. How \`sdk/Build.ps1\` Discovers Sources
- \`sdk/Build.ps1\` compiles every \`.c\` / \`.S\` file under \`app/\` (excluding \`app/synth/\`).
- Include paths provided by the build are: \`sdk/include\`, \`sdk/include/libc\`, \`app/synth\`, \`sdk/config\`, \`app\`, \`app/board\`.
- The linker validator checks \`sdk.elf\` with \`llvm-nm.exe\` to confirm all required binary SDK & synth symbols remain linked. **Do not delete \`app/synth/\` or stub out existing SDK symbols.**

## 3. Recommended Integration Steps (Windows x64)
1. Clone \`m-vave/fm1_open\` **outside** this repo (gitignored by \`.gitignore\`) using \`install_firmware.bat\` / \`install_firmware.ps1\`.
2. Copy the TR-6S modules from \`reference/tr6s/\` into a subfolder such as \`fm1_open/app/tr6s/\` (excluding standalone \`app_main.c\` if you are keeping \`m-vave/fm1_open\`'s existing control loop).
3. In your \`m-vave/fm1_open\` control/audio glue:
   - Call \`tr6s_fm1_init(&g_tr6s);\` once before audio starts.
   - In the audio render ISR before \`fm1_output_mix(output)\`, call \`tr6s_fm1_render_q23(&g_tr6s, output, FM1_BLOCK_FRAMES, true);\`.
   - In the panel poll / MIDI router, forward button/note bitmasks, encoder deltas, and GM Drum Note On events (channel 10, notes 36/38/41/39/42/46) to \`tr6s_fm1_poll_*()\` and \`tr6s_fm1_midi_note_on()\`.
   - Implement the four \`fm1_gfx_*\` drawing helpers in \`tr6s_ui.c\` using the existing LCD framebuffer in \`app/screen.c\` / \`app/board/fm1_lcd_hw.h\`.
4. Build with:
   \`\`\`powershell
   .\\sdk\\Build.ps1 -FirmwareOnly -Toolchain 'C:\\JL\\pi32'
   \`\`\`
   Output: \`build/dx7/generated/FM1_OFFICIAL_OPEN.fwsc\`

## 4. License & GitHub Safety
- **Keep \`m-vave/fm1_open/\` out of Apache-2.0 source repositories** — never commit \`sdk/lib/libfm1_engine.a\`, \`sdk/tools/pack/*\`, or \`app/*.c\` from \`m-vave/fm1_open\`.
- **If you distribute a compiled \`.fwsc\` firmware package**, \`m-vave/fm1_open\` requires compliance with **\`GPL-3.0-only WITH GPL-3.0-linking-exception\`** and \`THIRD_PARTY.md\` (including publishing a matching source archive URL via \`FM1_SOURCE_URL\`).
- **Always back up** factory projects, voices, and samples in FM1 Workbench before flashing, and note that newer FM-1 units may ship with \`UC25HQ80\` SPI flash (JEDEC ID \`0xB36014\`).
`;

  const readme = `# M-VAVE FM-1 — TR-6S Custom Firmware Source (${safeName} v${sanitizeCString(config.firmwareVersion)})

This package contains the standalone **TR-6S–inspired 6-track drum engine and sequencer** written in C99 (plus your active browser kit in \`tr6s_presets.h\`), a clean-room **Q23 / input-matrix adapter** (\`tr6s_fm1_adapter.h / .c\`), an integration guide (\`INTEGRATION.md\`), and setup scripts for the official **[\`m-vave/fm1_open\`](https://github.com/m-vave/fm1_open)** SDK.

## Why There Is No Pre-Built \`.fwsc\` / \`.bin\` Inside This ZIP

A real, flashable M-VAVE FM-1 firmware image (**\`FM1_OFFICIAL_OPEN.fwsc\`**) cannot be compiled inside a web browser or on Linux/macOS:

1. **Proprietary Windows toolchain required** — \`m-vave/fm1_open\` requires **Windows x64**, **PowerShell**, and the **JieLi Windows toolchain 2.5.3** (PI32v2 clang 4.0.1, normally installed at \`C:\\JL\\pi32\`). The build script verifies all 22 toolchain files against \`sdk/manifest.json\`.
2. **Strict SDK symbol checks** — \`sdk/Build.ps1\` inspects \`sdk.elf\` with \`llvm-nm.exe\` and requires the real \`m-vave/fm1_open\` runtime callbacks and binary SDK tables.
3. **Callback integration step** — The C files here (\`tr6s_fm_engine.c\`, \`tr6s_sequencer.c\`, \`tr6s_ui.c\`, \`tr6s_fm1_adapter.c\`, \`app_main.c\`) are clean, self-contained C99 modules that must be wired into \`m-vave/fm1_open/app/\` (see \`INTEGRATION.md\`) before compiling a custom TR-6S \`.fwsc\`.

*Never flash a fabricated or unlinked binary to your FM-1 — it can brick the device's SPI flash.*

## Package Contents
- \`tr6s_config.h\` — Hardware, audio, MIDI, and button/key configuration
- \`tr6s_presets.h\` — Your active browser kit and 8 variations exported as C structs
- \`tr6s_fm_engine.h / .c\` — 6-track TR-606, TR-808, TR-909 & FM-6S drum DSP (6-osc metallic hats, 2x oversampled SVF, 3-burst 808 / 4-burst 909 clap, TR-606 dry rim, CH/OH choke, reverb, delay, DJ filter, soft clip)
- \`tr6s_sequencer.h / .c\` — TR-REC 16-step sequencer (variations A–H, Fill, Swing, Probability, polyrhythmic Last Step, Performance Mode, Motion Lock)
- \`tr6s_fm1_adapter.h / .c\` — Clean-room Q23 (\`128\`-frame stereo) audio & \`41\`-key / \`7\`-encoder adapter matching \`m-vave/fm1_open\`
- \`tr6s_ui.c\` — Reference 240×240 TFT renderer and 27-key silicone keyboard mapping
- \`app_main.c\` — Reference standalone application entry point & dispatch
- \`INTEGRATION.md\` — Verified \`m-vave/fm1_open\` integration & license compliance guide
- \`install_firmware.ps1\` — Windows PowerShell setup & \`sdk/Build.ps1\` helper
- \`install_firmware.bat\` — Double-click Windows launcher for \`install_firmware.ps1\`
- \`install_firmware.sh\` — macOS / Linux / WSL SDK clone & reference copy script

## How to Build a Real \`FM1_OFFICIAL_OPEN.fwsc\` (Windows x64)

1. Install **Git for Windows** and **JieLi Windows toolchain 2.5.3**:
   - Download: \`https://jl-update.oss-cn-shenzhen.aliyuncs.com/2.5.3.exe\`
   - Default install folder: \`C:\\JL\\pi32\`
   - Expected SHA-256 of \`pi32\\bin\\clang.exe\`: \`d4bc97cf421c1ccc373dd8924ce88720ff7457b3f1478d15df4aeda6ae923bce\`
2. Double-click **\`install_firmware.bat\`** (or run \`./install_firmware.ps1\` in PowerShell).
   - Clones or reuses [\`m-vave/fm1_open\`](https://github.com/m-vave/fm1_open).
   - Copies these TR-6S C files into \`fm1_open\\reference\\tr6s\\\` without overwriting \`fm1_open\\app\\\`.
   - Verifies \`clang.exe\` and \`llvm-nm.exe\`.
3. Verify your toolchain by building the official \`.fwsc\`:
   \`\`\`powershell
   .\\install_firmware.ps1 -BuildOfficialSdk
   \`\`\`
   Or inside \`fm1_open\`:
   \`\`\`powershell
   .\\sdk\\Build.ps1 -FirmwareOnly -Toolchain 'C:\\JL\\pi32'
   \`\`\`
   Output file: **\`build/dx7/generated/FM1_OFFICIAL_OPEN.fwsc\`**
   (For a full distribution build with web updater \`build/official-web/FM1-Official-Open-Source.html\`, set \`$env:FM1_SOURCE_URL\` to your HTTPS source archive and run \`.\\build.bat --web\` then \`.\\build.bat --package\`.)
4. To run the custom TR-6S engine on hardware, follow \`INTEGRATION.md\` to connect \`tr6s_fm1_adapter.h / .c\` inside \`fm1_open/app/\`, then rebuild with \`sdk\\Build.ps1\`.

## Flashing & Safety Notes
- **Always back up** your factory projects, voices, and samples in **[FM1 Workbench](https://open.m-vave.com/fm1-workbench)** (Chrome/Edge, USB-C) before updating.
- Keep USB-C power connected during the entire flash.
- Some newer FM-1 hardware revisions ship with **\`UC25HQ80\`** SPI flash (JEDEC ID \`0xB36014\`). Make sure you use an up-to-date \`m-vave/fm1_open\` build/workbench release.

## License Note
- The TR-6S C source and clean-room adapter files in this package contain no GPL or proprietary SDK blobs and are safe to keep in an Apache-2.0 repository.
- When linked and distributed as a compiled \`.fwsc\` binary with \`m-vave/fm1_open\`, \`m-vave/fm1_open\`'s **GPL-3.0-only WITH GPL-3.0-linking-exception** and \`THIRD_PARTY.md\` terms apply.

## Hardware Controls (Exact M-VAVE FM-1 Layout)
### Left Panel
- **MASTER**: Master output volume
- **SELECT**: Select active track (\`BD\`, \`SD\`, \`LT\`, \`HC\`, \`CH\`, \`OH\`)
- **PRESETS**: Switch kit preset
- **ALGORITHM**: Switch drum model (\`TR-606\`, \`TR-808\`, \`TR-909\`, \`FM-6S\`)
- **OCT– / OCT+**: Previous / next variation (A–H)

### Right Panel
- **KNOB 1–4**: Tune, Decay, Color (FM index), Drive (with Motion Recording when \`REC\` is enabled)
- **Row 1**: \`FX\` · \`SEL\` · \`ENV\` · \`LFO\` · \`EDIT\` · \`GLO\`
- **Row 2**: \`HOME\` · \`SAVE\` · \`ARP\` · \`SEQ\` · \`PLAY\` · \`REC\`

### 27-Key Keyboard (F3–G5: 16 white + 11 black)
- **16 white keys (F3–G5)**: Toggle steps 01–16 for the selected track
- **Black keys 1–6 (F#3–F#4)**: Select & trigger track (\`BD\`, \`SD\`, \`LT\`, \`HC\`, \`CH\`, \`OH\`). In **Performance Mode** (press \`ARP\` again), holding a key activates live step fill for that instrument while **KNOB 1** adjusts speed (\`×0.5\`–\`×4\` / \`1/8\`–\`1/64\`) and **KNOB 4** adjusts velocity (\`40–120%\`) in real time
- **G#4 (hold)**: Play fill-in pattern
- **A#4**: Mute toggle for active track
- **C#5**: Next variation (A–H)
- **D#5**: Context action / Hit active track
- **F#5**: Clear active track

*All factory kits start **dry by default** (\`drive\`, \`reverb\`, \`delay\`, and \`filter\` set to 0).*
`;

  return [
    { path: 'tr6s_config.h', language: 'c', description: 'Hardware, audio, MIDI, and control configuration', content: configH },
    { path: 'tr6s_presets.h', language: 'c', description: 'Your active browser kit and 8 variations as C arrays', content: buildPresetsHeader(activePreset) },
    { path: 'tr6s_fm_engine.h', language: 'c', description: 'Struct and API definitions for the drum engine', content: engineH },
    { path: 'tr6s_fm_engine.c', language: 'c', description: 'TR-606, TR-808, TR-909 & FM-6S drum DSP, 2x SVF hats, choke & master FX', content: engineC },
    { path: 'tr6s_sequencer.h', language: 'c', description: 'Sequencer struct definitions (TR-REC, motion, sub-steps)', content: seqH },
    { path: 'tr6s_sequencer.c', language: 'c', description: 'Sample-accurate TR-6S clock, swing & probability', content: seqC },
    { path: 'tr6s_fm1_adapter.h', language: 'c', description: 'Clean-room m-vave/fm1_open Q23 & input-matrix adapter header', content: adapterH },
    { path: 'tr6s_fm1_adapter.c', language: 'c', description: 'Clean-room Q23 block bridge & 41-key / 7-encoder dispatcher', content: adapterC },
    { path: 'tr6s_ui.c', language: 'c', description: 'Reference 240×240 TFT renderer & 27-key mapping', content: uiC },
    { path: 'app_main.c', language: 'c', description: 'Reference standalone entry point & dispatch', content: appMainC },
    { path: 'INTEGRATION.md', language: 'markdown', description: 'Verified m-vave/fm1_open integration & license guide (EN)', content: integrationMd },
    { path: 'install_firmware.ps1', language: 'powershell', description: 'Windows SDK setup & sdk/Build.ps1 (.fwsc) helper', content: installPs1 },
    { path: 'install_firmware.bat', language: 'batch', description: 'Windows launcher for install_firmware.ps1', content: installBat },
    { path: 'install_firmware.sh', language: 'shell', description: 'macOS / Linux / WSL SDK setup script', content: installSh },
    { path: 'README.md', language: 'markdown', description: 'Real m-vave/fm1_open build & .fwsc flash guide (EN)', content: readme },
  ];
}
