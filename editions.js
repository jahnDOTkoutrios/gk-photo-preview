// Keep previous IDs and renderers. New designs can share any of these pieces.
window.editions = [
  {id:'01',name:'Single',layout:'single',navigation:'strip',index:'grid'},
  {id:'02',name:'Pairs',layout:'pairs',navigation:'text',index:'list'},
  {id:'03',name:'Sequence',layout:'sequence',navigation:'scroll',index:'grid'},
  {id:'04',name:'Reel',layout:'reel',navigation:'ticks',index:'list'},
  {id:'05',name:'Salon',layout:'salon',navigation:'projects',index:'grid'},
  {id:'06',name:'Cover',layout:'cover',navigation:'line',index:'list'},
  {id:'07',name:'Folio',layout:'folio',navigation:'folio',index:'prints',continuous:true},
  {id:'08',name:'Contact',layout:'contact',navigation:'folio',index:'prints'},
  {id:'09',name:'Stream',layout:'stream',navigation:'folio',index:'prints'},
  {id:'10',name:'Atlas',layout:'atlas',navigation:'folio',index:'prints',continuous:true},
  {id:'11',name:'Balance',layout:'atlas',navigation:'folio',index:'prints',continuous:true,balanced:true},
  {id:'12',name:'Compact',layout:'atlas',navigation:'folio',index:'prints',continuous:true,compact:true,openIndex:true},
  {id:'13',name:'Atlas II',layout:'atlas',navigation:'folio',index:'prints',continuous:true,balanced:true,compact:true},
  {id:'14',name:'Contact II',layout:'atlas',navigation:'folio',index:'prints',continuous:true,balanced:true,compact:true,openIndex:true,indexStyle:'dense'},
  {id:'15',name:'Register',layout:'atlas',navigation:'folio',index:'prints',continuous:true,balanced:true,compact:true,openIndex:true,indexStyle:'register',primary:true}
];
