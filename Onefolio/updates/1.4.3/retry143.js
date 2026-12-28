    // Two bounded foreground reads for orders executed outside the app.
    // The signature is stable across identical responses, preventing loops.
    const waiting143=JSON.stringify(C.filter(r=>!r.stale133&&!r.cached129&&r.pending143?.length)
      .map(r=>[r.accountId,r.pending143.map(p=>[p.symbol,p.net,p.held])]));
    A.useEffect(()=>{
      if(waiting143==="[]"||!c.length||!["dashboard","assets"].includes(e)||!hours142.until)return;
      const timers=[12000,40000].map(ms=>setTimeout(()=>{
        if(!document.hidden&&latest124.current?.c===c&&market142().until===hours142.until)
          latest124.current.fo()
      },ms));
      return ()=>timers.forEach(timer=>clearTimeout(timer))
    },[waiting143,c,e,hours142.until]);
