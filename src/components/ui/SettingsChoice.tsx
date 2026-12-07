import {useId,useLayoutEffect,useRef,useState} from 'react';
import {Check,ChevronDown} from 'lucide-react';
import './settings-choice.css';

export function SettingsChoice<Value extends string>({label,value,options,onChange,disabled,descriptionId,tourTarget}:{
  label:string;
  value:Value;
  options:readonly {value:Value;label:string}[];
  onChange:(value:Value)=>void;
  disabled?:boolean;
  descriptionId?:string;
  tourTarget?:string;
}) {
  const id=useId();
  const [open,setOpen]=useState(false);
  const field=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const selected=options.find(option=>option.value===value);

  useLayoutEffect(()=>{
    if (open) field.current?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  },[open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return <div ref={field} className="field settings-choice" onKeyDown={event=>{
    if (open && event.key==='Escape') {
      event.stopPropagation();
      close();
    }
  }}>
    <span id={id}>{label}</span>
    <button ref={trigger} type="button" className="settings-choice-trigger" data-tour={tourTarget}
      aria-labelledby={id} aria-describedby={descriptionId?`${id}-value ${descriptionId}`:`${id}-value`}
      aria-expanded={open} aria-controls={id+'-options'} aria-disabled={disabled || undefined}
      onClick={()=>{if (!disabled) setOpen(!open);}}>
      <span id={id+'-value'}>{selected?.label}</span>
      <ChevronDown size={17} aria-hidden="true"/>
    </button>
    <div id={id+'-options'} className="settings-choice-options" role="group" aria-labelledby={id} hidden={!open}>
      {options.map(option=><button key={option.value} type="button" aria-pressed={option.value===value} disabled={disabled}
        onClick={()=>{
          close();
          if (option.value!==value) onChange(option.value);
        }}>
        <span>{option.label}</span>
        {option.value===value&&<Check size={17} aria-hidden="true"/>}
      </button>)}
    </div>
  </div>;
}
