#!/usr/bin/env bash
# Smoke test on an emulator: the title (crane swinging over the skyline), site 1 built on
# autopilot to the top, the results, the upgrades, back to the title.
PKG=com.anuragstpl.craneday
source "$(dirname "$0")/${SMOKE_HEAD:-head.sh}"
shot 01-title
connect
js "JSON.stringify({banner: getComputedStyle(document.documentElement).getPropertyValue('--banner'), top: getComputedStyle(document.documentElement).getPropertyValue('--top'), text: __g.text().slice(0,60), gl: !!document.createElement('canvas').getContext('webgl2')})"
js "__g.auto(1, 12)"
shot 02-building
js "(async()=>{for(let i=0;i<90&&!document.querySelector('#btn-next');i++) await new Promise(r=>setTimeout(r,1000)); if(!document.querySelector('#btn-next')) await __round.end(); await new Promise(r=>setTimeout(r,3000)); return __g.text().slice(0,200)})()"
shot 03-result
js "(async()=>{__g.go.upgrades(); await new Promise(r=>setTimeout(r,1500)); return __g.text().slice(0,200)})()"
shot 04-upgrades
js "(async()=>{__g.go.title(); await new Promise(r=>setTimeout(r,3000)); return __g.core('state',{})})()"
shot 05-title
finish
