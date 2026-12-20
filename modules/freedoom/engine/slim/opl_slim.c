// SPDX-License-Identifier: GPL-2.0-or-later
// The OPL chip for the page: replaces chocolate-doom's opl.c and opl_sdl.c, which need threads and SDL.
// The page's audio callback calls slim_opl_fill; song timers run inside it, on the same thread as the game.

#include <emscripten.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "opl.h"
#include "opl3.h"
#include "opl_queue.h"

unsigned int opl_sample_rate = 44100;

static opl3_chip chip;
static opl_callback_queue_t *queue;
static uint64_t current_time;
static uint64_t pause_offset;
static int paused;
static int opl_ready;
static int register_num;

void OPL_SetSampleRate(unsigned int rate)
{
    opl_sample_rate = rate;
}

opl_init_result_t OPL_Init(unsigned int port_base)
{
    (void) port_base;
    queue = OPL_Queue_Create();
    current_time = 0;
    pause_offset = 0;
    paused = 0;
    OPL3_Reset(&chip, opl_sample_rate);
    opl_ready = 1;
    return OPL_INIT_OPL3;
}

void OPL_Shutdown(void)
{
    if (!opl_ready) return;
    opl_ready = 0;
    OPL_Queue_Destroy(queue);
    queue = NULL;
}

void OPL_WritePort(opl_port_t port, unsigned int value)
{
    if (!opl_ready) return;
    if (port == OPL_REGISTER_PORT) register_num = value;
    else if (port == OPL_REGISTER_PORT_OPL3) register_num = value | 0x100;
    else if (port == OPL_DATA_PORT) OPL3_WriteRegBuffered(&chip, register_num, value);
}

unsigned int OPL_ReadPort(opl_port_t port)
{
    (void) port;
    return 0;
}

unsigned int OPL_ReadStatus(void)
{
    return 0;
}

void OPL_WriteRegister(int reg, int value)
{
    OPL_WritePort(reg & 0x100 ? OPL_REGISTER_PORT_OPL3 : OPL_REGISTER_PORT, reg);
    OPL_WritePort(OPL_DATA_PORT, value);
}

opl_init_result_t OPL_Detect(void)
{
    return OPL_INIT_OPL3;
}

void OPL_InitRegisters(int opl3)
{
    int r;

    for (r = OPL_REGS_LEVEL; r <= OPL_REGS_LEVEL + OPL_NUM_OPERATORS; ++r) OPL_WriteRegister(r, 0x3f);
    for (r = OPL_REGS_ATTACK; r <= OPL_REGS_WAVEFORM + OPL_NUM_OPERATORS; ++r) OPL_WriteRegister(r, 0x00);
    for (r = 1; r < OPL_REGS_LEVEL; ++r) OPL_WriteRegister(r, 0x00);

    OPL_WriteRegister(OPL_REG_WAVEFORM_ENABLE, 0x20);

    if (opl3)
    {
        OPL_WriteRegister(OPL_REG_NEW, 0x01);
        for (r = OPL_REGS_LEVEL; r <= OPL_REGS_LEVEL + OPL_NUM_OPERATORS; ++r) OPL_WriteRegister(r | 0x100, 0x3f);
        for (r = OPL_REGS_ATTACK; r <= OPL_REGS_WAVEFORM + OPL_NUM_OPERATORS; ++r) OPL_WriteRegister(r | 0x100, 0x00);
        for (r = 1; r < OPL_REGS_LEVEL; ++r) OPL_WriteRegister(r | 0x100, 0x00);
    }

    OPL_WriteRegister(OPL_REG_FM_MODE, 0x40);
    if (opl3) OPL_WriteRegister(OPL_REG_NEW, 0x01);
}

void OPL_SetCallback(uint64_t us, opl_callback_t callback, void *data)
{
    if (opl_ready) OPL_Queue_Push(queue, callback, data, current_time - pause_offset + us);
}

void OPL_ClearCallbacks(void)
{
    if (opl_ready) OPL_Queue_Clear(queue);
}

void OPL_AdjustCallbacks(float factor)
{
    if (opl_ready) OPL_Queue_AdjustCallbacks(queue, current_time, factor);
}

void OPL_Lock(void) {}
void OPL_Unlock(void) {}
void OPL_Delay(uint64_t us) { (void) us; }

void OPL_SetPaused(int value)
{
    paused = value;
}

static void advance_time(unsigned int nsamples)
{
    opl_callback_t callback;
    void *data;
    uint64_t us = ((uint64_t) nsamples * OPL_SECOND) / opl_sample_rate;

    current_time += us;
    if (paused) pause_offset += us;

    while (!OPL_Queue_IsEmpty(queue) && current_time >= OPL_Queue_Peek(queue) + pause_offset)
    {
        if (!OPL_Queue_Pop(queue, &callback, &data)) break;
        callback(data);
    }
}

// Fills `frames` stereo frames of signed 16 bit samples; returns 0 when no song chip is up.
EMSCRIPTEN_KEEPALIVE int slim_opl_fill(int16_t *out, unsigned int frames)
{
    unsigned int filled = 0;

    if (!opl_ready)
    {
        memset(out, 0, frames * 4);
        return 0;
    }

    while (filled < frames)
    {
        unsigned int n = frames - filled;

        if (!paused && !OPL_Queue_IsEmpty(queue))
        {
            uint64_t due = OPL_Queue_Peek(queue) + pause_offset;
            uint64_t until = due > current_time ? ((due - current_time) * opl_sample_rate + OPL_SECOND - 1) / OPL_SECOND : 0;
            if (until < n) n = (unsigned int) until;
        }

        OPL3_GenerateStream(&chip, out + filled * 2, n);
        filled += n;
        advance_time(n);
    }
    return 1;
}
