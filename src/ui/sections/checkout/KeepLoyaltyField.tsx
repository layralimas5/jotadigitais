interface KeepLoyaltyFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Cashback: por padrão o saldo é descontado sozinho ao finalizar. Marcado, o banco não abate nada e o saldo fica para a
 * próxima compra. O valor do saldo não aparece aqui: o Jota quer mostrar só quando o cliente tiver login.
 */
export function KeepLoyaltyField({ checked, onChange, disabled = false }: KeepLoyaltyFieldProps) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-fog has-[:disabled]:cursor-default">
      <input
        type="checkbox"
        name="keepLoyalty"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-electric"
      />
      <span>
        Guardar meu saldo de cashback para a próxima compra.
        <span className="block text-xs text-mist">Se você tem saldo, ele é descontado nesta compra quando esta opção fica desmarcada.</span>
      </span>
    </label>
  );
}
