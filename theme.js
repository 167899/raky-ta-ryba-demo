(()=>{
 const root=document.documentElement,key='raky.theme'
 function apply(value){
   const dark=value==='dark'
   root.dataset.theme=dark?'dark':'light'
   const button=document.getElementById('themeSwitch')
   if(button)button.title=button.ariaLabel=dark?'Увімкнути світлу тему':'Увімкнути темну тему'
 }
 function restore(){try{apply(localStorage.getItem(key))}catch{apply(root.dataset.theme)}}
 restore()
 document.addEventListener('DOMContentLoaded',()=>{
   apply(root.dataset.theme)
   document.getElementById('themeSwitch').onclick=()=>{
     apply(root.dataset.theme==='dark'?'light':'dark')
     try{localStorage.setItem(key,root.dataset.theme)}catch{}
   }
 })
 window.addEventListener('storage',e=>{if(e.key===key||e.key===null)restore()})
 window.addEventListener('pageshow',restore)
})()