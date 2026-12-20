// SPDX-License-Identifier: GPL-2.0-or-later
// The page's side of the engine: a clock the page sets, a key queue, and the few calls the shell needs.

#include <emscripten.h>
#include <stdint.h>
#include <stdio.h>

#include "d_event.h"
#include "d_loop.h"
#include "d_main.h"
#include "doomgeneric.h"
#include "doomkeys.h"
#include "doomstat.h"
#include "g_game.h"
#include "m_argv.h"
#include "p_local.h"
#include "p_mobj.h"
#include "p_spec.h"
#include "p_saveg.h"

#include "s_sound.h"

#define KEYQUEUE_SIZE 64

static unsigned short key_queue[KEYQUEUE_SIZE];
static unsigned int key_write;
static unsigned int key_read;
static uint32_t clock_ms;

void DG_Init(void) {}

void DG_DrawFrame(void) {}

// A wait for the next tic only moves the engine's own clock; the page decides when a tic is due.
void DG_SleepMs(uint32_t ms)
{
    clock_ms += ms;
}

uint32_t DG_GetTicksMs(void)
{
    return clock_ms;
}

void DG_SetWindowTitle(const char *title)
{
    (void) title;
}

int DG_GetKey(int *pressed, unsigned char *key)
{
    unsigned short data;

    if (key_read == key_write) return 0;
    data = key_queue[key_read];
    key_read = (key_read + 1) % KEYQUEUE_SIZE;
    *pressed = data >> 8;
    *key = data & 0xFF;
    return 1;
}

EMSCRIPTEN_KEEPALIVE void slim_set_time(uint32_t ms)
{
    clock_ms = ms;
}

EMSCRIPTEN_KEEPALIVE void slim_key(int pressed, int key)
{
    unsigned int next = (key_write + 1) % KEYQUEUE_SIZE;

    if (next == key_read) return;
    key_queue[key_write] = (unsigned short) ((pressed << 8) | (key & 0xFF));
    key_write = next;
}

// Movement adds up between tics: the engine takes the last mouse event of a tic, not the sum.
static int mouse_pending;

EMSCRIPTEN_KEEPALIVE void slim_mouse(int dx)
{
    mouse_pending += dx;
}

static void post_mouse(void)
{
    event_t ev;

    if (mouse_pending == 0) return;
    ev.type = ev_mouse;
    ev.data1 = 0;
    ev.data2 = mouse_pending;
    ev.data3 = 0;
    mouse_pending = 0;
    D_PostEvent(&ev);
}

extern char slim_error_text[];
extern int slim_span_start;
extern int slim_span_count;
extern int slim_span_stride;
extern int slim_freedoom_names;
void G_SlimNextWeapon(int dir);

EMSCRIPTEN_KEEPALIVE const char *slim_last_error(void)
{
    return slim_error_text;
}

EMSCRIPTEN_KEEPALIVE void slim_names(int freedoom)
{
    slim_freedoom_names = freedoom;
}

EMSCRIPTEN_KEEPALIVE void slim_new_game(int skill, int episode, int map)
{
    G_DeferedInitNew(skill - 1, episode, map);
}

EMSCRIPTEN_KEEPALIVE void slim_weapon(int dir)
{
    G_SlimNextWeapon(dir);
}

EMSCRIPTEN_KEEPALIVE void slim_tick(void)
{
    post_mouse();
    doomgeneric_Tick();
}

EMSCRIPTEN_KEEPALIVE uint32_t *slim_screen(void)
{
    return DG_ScreenBuffer;
}

// gamestate, episode, map, tic, health, menu open, level start tic, paused
static int slim_count_thinkers(int targeting)
{
    int n = 0;
    thinker_t *th;

    for (th = thinkercap.next; th != &thinkercap; th = th->next)
    {
        if (targeting && th->function.acp1 == (actionf_p1) P_MobjThinker && ((mobj_t *) th)->target)
            n++;
        else if (!targeting && th->function.acp1 == (actionf_p1) T_FireFlicker)
            n++;
    }
    return n;
}

EMSCRIPTEN_KEEPALIVE int slim_state(int field)
{
    switch (field)
    {
        case 0: return gamestate;
        case 1: return gameepisode;
        case 2: return gamemap;
        case 3: return gametic;
        case 4: return players[consoleplayer].health;
        case 5: return menuactive;
        case 6: return levelstarttic;
        case 7: return paused;
        case 8: return gameaction;
        case 9: return usergame;
        case 10: return gameskill + 1;
        case 11: return slim_span_start;
        case 12: return slim_span_count;
        case 13: return slim_span_stride;
        case 14: return players[consoleplayer].mo ? (int) (players[consoleplayer].mo->angle >> 16) : -1;
        case 15: return players[consoleplayer].message != NULL;
        case 16: return slim_count_thinkers(0);
        case 17: return slim_count_thinkers(1);
        case 18: return leveltime;
        default: return -1;
    }
}

EMSCRIPTEN_KEEPALIVE void slim_volumes(int sfx, int music)
{
    S_SetSfxVolume(sfx);
    S_SetMusicVolume(music);
}

EMSCRIPTEN_KEEPALIVE int slim_carry_size(void)
{
    return G_SlimCarrySize();
}

EMSCRIPTEN_KEEPALIVE const int *slim_carry(void)
{
    return G_SlimCarry();
}

EMSCRIPTEN_KEEPALIVE void slim_apply_carry(const int *in)
{
    G_SlimApplyCarry(in);
}

EMSCRIPTEN_KEEPALIVE int slim_save_version(void)
{
    return SLIM_SAVE_VERSION;
}

EMSCRIPTEN_KEEPALIVE void slim_save(int slot)
{
    extern int slim_quiet_save;
    slim_quiet_save = slot == 0;
    G_SaveGame(slot, "SLIM");
}

EMSCRIPTEN_KEEPALIVE int slim_sector_count(void)
{
    return numsectors;
}

EMSCRIPTEN_KEEPALIVE void slim_sector_heights(int *out)
{
    int i;

    for (i = 0; i < numsectors; i++)
    {
        out[i * 2] = sectors[i].floorheight;
        out[i * 2 + 1] = sectors[i].ceilingheight;
    }
}

EMSCRIPTEN_KEEPALIVE void slim_kill(void)
{
    if (players[consoleplayer].mo)
        P_DamageMobj(players[consoleplayer].mo, NULL, NULL, 10000);
}

EMSCRIPTEN_KEEPALIVE void slim_load(int slot)
{
    G_LoadGame(P_SaveGameFile(slot));
}

EMSCRIPTEN_KEEPALIVE const char *slim_save_path(int slot)
{
    return P_SaveGameFile(slot);
}

int main(int argc, char **argv)
{
    doomgeneric_Create(argc, argv);
    return 0;
}
