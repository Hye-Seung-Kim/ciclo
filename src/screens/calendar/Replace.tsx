import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Button, Screen, TopBar } from "../../ui";
import { useCiclo } from "../../state/hooks";
import s from "./calendar.module.css";

/** C3 How to replace B */
export default function Replace() {
  const { id = "" } = useParams();
  const { state, actions } = useCiclo();
  const navigate = useNavigate();
  const b = state.batteries.find((x) => x.id === id && x.status !== "retired");
  if (!b) return <Navigate to="/calendar" replace />;

  const steps = [
    { title: "Pick a certified battery", body: <>UL 2849 or UL 2271 on the label. Same voltage as your bike.</> },
    { title: "Drop off the old one", body: <>Never in the trash. Take it to a battery drop off.</> },
    {
      title: "Add the new one",
      body: (
        <>
          Scan it. {b.id} moves to{" "}
          <Link to="/calendar/past" className={s.inlineLink}>
            past batteries
          </Link>
          .
        </>
      ),
    },
  ];

  return (
    <Screen>
      <TopBar title={`How to replace ${b.id}`} />
      <ol style={{ display: "contents" }}>
        {steps.map((st, i) => (
          <li key={st.title} className={s.step}>
            <div className={s.stepHead}>
              <span aria-hidden="true">{i + 1}</span>
              <h2>{st.title}</h2>
            </div>
            <p>{st.body}</p>
          </li>
        ))}
      </ol>
      <div className={s.spacer} />
      <Button
        onClick={() => {
          actions.startDraft();
          navigate("/onboarding/scan?from=batteries");
        }}
      >
        Add new battery
      </Button>
    </Screen>
  );
}
