function greeks128(f,spot,days,vol,rate,yieldPct){
 const sign=f?.optionType==="call"?1:f?.optionType==="put"?-1:0;
 const raw=[spot,f?.strike,days,vol,rate,yieldPct];
 if(!sign||!raw.every(v=>typeof v==="number"||typeof v==="string"&&v.trim()!==""))return null;
 const [S,K,D,V,R,Q]=raw.map(Number);
 if(![S,K,D,V,R,Q].every(Number.isFinite)||S<=0||K<=0||D<=0||V<=0)return null;
 const T=D/365,sigma=V/100,r=R/100,q=Q/100;
 const root=Math.sqrt(T),width=sigma*root;
 if(!(width>0&&Number.isFinite(width)))return null;
 const d1=(Math.log(S)-Math.log(K)+(r-q)*T)/width+width/2;
 const d2=d1-width;
 const stockDiscount=Math.exp(-q*T);
 const density=stockDiscount*Math.exp(-d1*d1/2)/Math.sqrt(2*Math.PI);
 const delta=sign*stockDiscount*nd(sign*d1);
 const strikeLeg=sign*K*Math.exp(-r*T)*nd(sign*d2);
 // Per underlying unit. Theta uses calendar days, vega and rho use percentage points.
 const values={
   delta,
   gamma:density/(S*width),
   theta:(-S*density*sigma/(2*root)+q*S*delta-r*strikeLeg)/365,
   vega:S*density*root/100,
   rho:T*strikeLeg/100
 };
 return Object.values(values).every(Number.isFinite)?values:null
}
