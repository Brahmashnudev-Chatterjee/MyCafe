import mandalaLogo from "../assets/cafe-rasa-mandala.svg";

export default function MandalaBackground() {
  return (
    <div className="mandala-watermark" aria-hidden="true">
      <img src={mandalaLogo} alt="" />
    </div>
  );
}
