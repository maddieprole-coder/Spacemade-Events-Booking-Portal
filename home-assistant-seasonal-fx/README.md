# Seasonal FX for Home Assistant

Animated seasonal effects over every dashboard. Shapes are drawn as vectors at
the screen's own pixel density, so they stay sharp on phones and wall tablets.
There is no card to add.

## Install

1. Copy `custom_components/seasonal_fx` into the `custom_components` folder of
   your Home Assistant config (create that folder if it is missing).
2. Restart Home Assistant.
3. Go to **Settings > Devices & services > Add integration > Seasonal FX**.
4. Reload the browser or app.

HACS can install it too, once this folder is the root of its own public
GitHub repository.

## Control

| Entity | What it does |
| --- | --- |
| Seasonal effect | Automatic, Off, or one fixed effect |
| Seasonal effect intensity | 20-200 % of the normal amount |

Automatic uses the date. The seasons swap over in the southern hemisphere.

| Dates | Effect |
| --- | --- |
| 1 Dec - 5 Jan | Christmas: snow, fairy lights and Santa |
| 31 Dec from 18:00, 1 Jan | New Year's Eve: glitter, fireworks, midnight countdown and greeting |
| 5 Nov | Fireworks |
| 14 Feb | Valentine's Day |
| 24 - 31 Oct | Halloween |
| Other winter / spring / summer / autumn days | Snow / blossom / fireflies / leaves |

Birthday is only shown when you, or an automation, select it.

- **Turn one screen off:** open a dashboard on it once with `?seasonal_fx=off`
  at the end of the address. Use `?seasonal_fx=on` to undo.
- **Try an effect:** run `seasonalFx.preview("halloween")` in the browser console.
- **See Santa now:** run `seasonalFx.santa()` in the console while Christmas is
  showing. Otherwise he crosses about once a minute, in alternate directions.
- **Reduced motion:** devices that ask for it get a still picture.
- **Slow screens:** get fewer objects, not blurrier ones.

## Change it

- Dates: `custom_components/seasonal_fx/seasons.py`
- Drawings: `custom_components/seasonal_fx/frontend/seasonal-fx.js`

Raise `version` in `manifest.json` after changing the script, or browsers keep
the old copy.
