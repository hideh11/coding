/* Additional public observations for the state-aware opponent classifier.
 * Keep 45 original entries unchanged. The player's own information is visible. */
(function (g) {
  'use strict';
  const names = ['myDef','mySpD','foeDef','foeSpD','myAlive','myItem','myConsumed','foeConsumed',
    'mySash','myScarf','myLifeOrb','myVest','snow','sand','grassy','electric','psychic','misty',
    'myReflect','myLightScreen','foeReflect','foeLightScreen','myTailwind','myRocks','mySpikes'];
  const alive=p=>p && p.selected && !p.fainted && p.hpPercent!==0 && p.currentHP!==0;
  const consumed=p=>p.item==='none'||p.itemConsumed===true||p.itemLost===true||p.itemState==='removed'||p.itemState==='used';
  const stat=(p,k)=>Number(p.boosts?.[k])||0;
  const extra=ctx=>{
    const a=ctx.team[ctx.active||0], b=ctx.foe, field=ctx.field||{},
      left=field.attackerSide||{},right=field.defenderSide||{};
    const item=consumed(a)||field.isMagicRoom?'':a.item;
    return [stat(a,'def'),stat(a,'spd'),stat(b,'def'),stat(b,'spd'),
      ctx.team.filter(alive).length,+!!item,+consumed(a),+consumed(b),
      +(item==='Focus Sash'),+(item==='Choice Scarf'),+(item==='Life Orb'),+(item==='Assault Vest'),
      +(field.weather==='Snow'),+(field.weather==='Sand'),
      ...['Grassy','Electric','Psychic','Misty'].map(t=>+(field.terrain===t)),
      +!!(left.isReflect||left.isAuroraVeil),+!!(left.isLightScreen||left.isAuroraVeil),
      +!!(right.isReflect||right.isAuroraVeil),+!!(right.isLightScreen||right.isAuroraVeil),
      +!!left.isTailwind,+!!left.isSR,Number(left.spikes)||0];
  };
  g.StateFeatures=Object.freeze({names:Object.freeze(names),extra});
})(window);
