import * as React from "react";

import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

function UiPrimitiveRefSmoke() {
  const inputRef = React.useRef<React.ElementRef<typeof Input>>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const switchRef = React.useRef<React.ElementRef<typeof Switch>>(null);
  const sliderRef = React.useRef<HTMLDivElement>(null);

  return (
    <div>
      <Input ref={inputRef} name="email" />
      <Textarea ref={textareaRef} name="notes" />
      <Switch ref={switchRef} name="enabled" />
      <Slider ref={sliderRef} value={[25, 75]} min={0} max={100} />
    </div>
  );
}

export { UiPrimitiveRefSmoke };
