// SPDX-License-Identifier: GPL-2.0-or-later
// Sound effects for the page: hands each sound lump to the page, which plays it with Web Audio.

#include <emscripten.h>
#include <stdint.h>
#include <string.h>

#include "doomtype.h"
#include "i_sound.h"
#include "m_misc.h"
#include "sounds.h"
#include "w_wad.h"
#include "z_zone.h"

EM_JS(void, js_sfx_start, (int lump, const uint8_t *data, int len, int channel, int vol, int sep), {
    Module.slim.sfxStart(lump, data, len, channel, vol, sep);
});
EM_JS(void, js_sfx_params, (int channel, int vol, int sep), { Module.slim.sfxParams(channel, vol, sep); });
EM_JS(void, js_sfx_stop, (int channel), { Module.slim.sfxStop(channel); });
EM_JS(int, js_sfx_playing, (int channel), { return Module.slim.sfxPlaying(channel) ? 1 : 0; });

static boolean use_prefix;

static boolean Slim_InitSound(boolean prefix)
{
    use_prefix = prefix;
    return true;
}

static void Slim_ShutdownSound(void) {}

static int Slim_GetSfxLumpNum(sfxinfo_t *sfx)
{
    char name[9];

    if (sfx->link != NULL) sfx = sfx->link;
    if (use_prefix) M_snprintf(name, sizeof(name), "ds%s", sfx->name);
    else M_StringCopy(name, sfx->name, sizeof(name));
    return W_CheckNumForName(name);
}

static void Slim_UpdateSound(void) {}

static void Slim_UpdateSoundParams(int channel, int vol, int sep)
{
    js_sfx_params(channel, vol, sep);
}

static int Slim_StartSound(sfxinfo_t *sfx, int channel, int vol, int sep)
{
    int lump = sfx->lumpnum;

    if (lump < 0) return -1;
    js_sfx_start(lump, W_CacheLumpNum(lump, PU_STATIC), W_LumpLength(lump), channel, vol, sep);
    return channel;
}

static void Slim_StopSound(int channel)
{
    js_sfx_stop(channel);
}

static boolean Slim_SoundIsPlaying(int channel)
{
    return js_sfx_playing(channel);
}

static snddevice_t devices[] = { SNDDEVICE_SB, SNDDEVICE_PAS, SNDDEVICE_GUS, SNDDEVICE_WAVEBLASTER, SNDDEVICE_SOUNDCANVAS, SNDDEVICE_AWE32 };

sound_module_t DG_sound_module =
{
    devices,
    arrlen(devices),
    Slim_InitSound,
    Slim_ShutdownSound,
    Slim_GetSfxLumpNum,
    Slim_UpdateSound,
    Slim_UpdateSoundParams,
    Slim_StartSound,
    Slim_StopSound,
    Slim_SoundIsPlaying,
    NULL,
};

int use_libsamplerate = 0;
float libsamplerate_scale = 0.65f;
