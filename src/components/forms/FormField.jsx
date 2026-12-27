import React, { useState } from 'react';
import './FormField.css';

const FormField = ({
    label,
    type = 'text',
    name,
    value,
    onChange,
    error,
    required = false,
    placeholder,
    disabled = false,
    helpText,
    icon: Icon,
    className = '',
    variant = 'default' // 'default' o 'dark-focused'
}) => {
    const [isFocused, setIsFocused] = useState(false);

    return (
        <div className={`form-group ${className}`} style={{ width: '100%' }}>
            {label && (
                <label htmlFor={name}>
                    {label}
                    {required && <span className="text-danger"> *</span>}
                </label>
            )}
            <div className={`form-field-input-wrap ${isFocused ? 'is-focused' : ''}`}>
                {Icon && <Icon size={18} className="form-field-icon" />}
                <input
                    type={type}
                    id={name}
                    name={name}
                    value={value}
                    onChange={onChange}
                    className={`form-input form-field-input variant-${variant} ${Icon ? 'has-icon' : ''} ${error ? 'error' : ''}`}
                    placeholder={placeholder}
                    required={required}
                    disabled={disabled}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                            e.target.blur();
                        }
                    }}
                />
            </div>
            {helpText && <small className="text-muted">{helpText}</small>}
            {error && <span className="error-message">{error}</span>}
        </div>
    );
};

export default FormField;
